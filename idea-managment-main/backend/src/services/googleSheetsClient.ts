import axios from 'axios';
import crypto from 'crypto';
import fs from 'fs';

export interface SheetCellUpdate {
  range: string;
  values: any[][];
}

export interface GoogleSheetsTransport {
  isConfigured: () => boolean;
  getSheetName: () => string;
  getSpreadsheetId: () => string;
  readSheetRows: () => Promise<string[][]>;
  readHeaderFormulas?: () => Promise<string[]>;
  readSheetRanges?: (sheetName: string, ranges: string[]) => Promise<string[][][]>;
  batchUpdateCells: (updates: SheetCellUpdate[]) => Promise<void>;
  appendSheetRows: (rows: any[][]) => Promise<void>;
  deleteSheetRows?: (rowNumbers1Based: number[]) => Promise<void>;
}

interface TokenCache {
  token: string;
  expiresAtMs: number;
  cacheKey: string;
}

let tokenCache: TokenCache | null = null;
let cachedSaJson: { path: string; email: string; privateKey: string } | null = null;
let testTransportOverride: GoogleSheetsTransport | null = null;

export function setGoogleSheetsTransportForTesting(
  transport: GoogleSheetsTransport | null
): void {
  testTransportOverride = transport;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function resolveServiceAccountCredentials(): {
  spreadsheetId: string;
  sheetName: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const spreadsheetId = (process.env.GSHEET_SYNC_SPREADSHEET_ID || '').trim();
  const sheetName = (process.env.GSHEET_SYNC_SHEET_NAME || 'Data').trim() || 'Data';
  if (!spreadsheetId) return null;

  let clientEmail = (process.env.GSHEET_SERVICE_ACCOUNT_EMAIL || '').trim();
  let privateKey = (process.env.GSHEET_SERVICE_ACCOUNT_PRIVATE_KEY || '')
    .replace(/\\n/g, '\n')
    .trim();

  const jsonPath = (process.env.GSHEET_SERVICE_ACCOUNT_JSON_PATH || '').trim();
  if ((!clientEmail || !privateKey) && jsonPath) {
    if (cachedSaJson && cachedSaJson.path === jsonPath) {
      clientEmail = cachedSaJson.email;
      privateKey = cachedSaJson.privateKey;
    } else if (fs.existsSync(jsonPath)) {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (parsed?.client_email && parsed?.private_key) {
        clientEmail = String(parsed.client_email).trim();
        privateKey = String(parsed.private_key).trim();
        cachedSaJson = { path: jsonPath, email: clientEmail, privateKey };
      }
    }
  }

  if (!clientEmail || !privateKey) return null;
  return { spreadsheetId, sheetName, clientEmail, privateKey };
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const NETWORK_ERROR_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'ECONNABORTED', 'EAI_AGAIN', 'ENOTFOUND']);
const MAX_RETRY_DELAY_MS = 64000;

function envNumber(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Google Sheets giới hạn khoảng 60 lần đọc và 60 lần ghi mỗi phút cho một tài
 * khoản dịch vụ. Lỗi 429 nghĩa là Google đã từ chối yêu cầu, nên luôn an toàn
 * để thử lại. Lỗi 5xx hoặc lỗi mạng thì chưa chắc Google đã xử lý hay chưa, nên
 * chỉ thử lại với thao tác ghi đè được nhiều lần (đọc, cập nhật ô), không thử
 * lại thao tác thêm dòng để tránh dòng bị nhân đôi.
 */
async function withSheetsRetry<T>(idempotent: boolean, fn: () => Promise<T>): Promise<T> {
  const baseMs = envNumber('GSHEET_SYNC_RETRY_BASE_MS', 1000);
  const maxRetries = envNumber('GSHEET_SYNC_MAX_RETRIES', 6);
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (err: any) {
      const status = Number(err?.response?.status);
      const isNetwork = !err?.response && NETWORK_ERROR_CODES.has(String(err?.code));
      const retryable = status === 429 || (idempotent && (RETRYABLE_STATUS.has(status) || isNetwork));
      if (!retryable || attempt >= maxRetries) throw err;

      const retryAfterSec = Number(err?.response?.headers?.['retry-after']);
      const backoff = baseMs * 2 ** attempt + Math.random() * baseMs;
      const delay = Math.min(
        MAX_RETRY_DELAY_MS,
        Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? Math.max(backoff, retryAfterSec * 1000) : backoff
      );
      console.warn(`[GSHEET_SYNC] Google Sheets trả lỗi ${status || err?.code}, thử lại sau ${Math.round(delay)}ms`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export function columnIndexToA1(index: number): string {
  let n = index;
  let col = '';
  while (n >= 0) {
    col = String.fromCharCode((n % 26) + 65) + col;
    n = Math.floor(n / 26) - 1;
  }
  return col;
}

export function escapeSheetNameForA1(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

export function isSheetsWriteConfigured(): boolean {
  if (testTransportOverride) return testTransportOverride.isConfigured();
  return resolveServiceAccountCredentials() !== null;
}

export function getSheetConfigInfo(): {
  configured: boolean;
  spreadsheetIdMasked: string;
  sheetName: string;
} {
  if (testTransportOverride) {
    const id = testTransportOverride.getSpreadsheetId();
    return {
      configured: testTransportOverride.isConfigured(),
      spreadsheetIdMasked: id ? `${id.slice(0, 6)}...${id.slice(-4)}` : '',
      sheetName: testTransportOverride.getSheetName(),
    };
  }
  const spreadsheetId = (process.env.GSHEET_SYNC_SPREADSHEET_ID || '').trim();
  const sheetName = (process.env.GSHEET_SYNC_SHEET_NAME || 'Data').trim() || 'Data';
  const configured = resolveServiceAccountCredentials() !== null;
  const spreadsheetIdMasked =
    spreadsheetId.length > 12
      ? `${spreadsheetId.slice(0, 6)}...${spreadsheetId.slice(-4)}`
      : spreadsheetId;
  return { configured, spreadsheetIdMasked, sheetName };
}

async function getGoogleAccessToken(clientEmail: string, privateKey: string): Promise<string> {
  const cacheKey = `${clientEmail}:${privateKey.slice(0, 32)}`;
  const nowMs = Date.now();
  if (tokenCache && tokenCache.cacheKey === cacheKey && nowMs < tokenCache.expiresAtMs - 300000) {
    return tokenCache.token;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await axios.post<{ access_token: string; expires_in?: number }>(
    'https://oauth2.googleapis.com/token',
    body.toString(),
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
    }
  );

  const token = res.data?.access_token;
  if (!token) {
    throw new Error('Không lấy được OAuth token từ Google Service Account');
  }
  const expiresInSec = Number(res.data?.expires_in || 3600);
  tokenCache = {
    token,
    expiresAtMs: nowMs + expiresInSec * 1000,
    cacheKey,
  };
  return token;
}

export function readHeaderFormulas(): Promise<string[]> {
  return withSheetsRetry(true, async () => {
    if (testTransportOverride) {
      return testTransportOverride.readHeaderFormulas
        ? testTransportOverride.readHeaderFormulas()
        : [];
    }
    return httpReadHeaderFormulas();
  });
}

async function httpReadHeaderFormulas(): Promise<string[]> {
  const creds = resolveServiceAccountCredentials();
  if (!creds) {
    throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID');
  }

  const token = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
  const range = encodeURIComponent(`${escapeSheetNameForA1(creds.sheetName)}!1:1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    creds.spreadsheetId
  )}/values/${range}?valueRenderOption=FORMULA`;

  const res = await axios.get<{ values?: string[][] }>(url, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 25000,
  });

  return Array.isArray(res.data?.values?.[0]) ? res.data.values[0] : [];
}

export function readSheetRows(): Promise<string[][]> {
  return withSheetsRetry(true, () =>
    testTransportOverride ? testTransportOverride.readSheetRows() : httpReadSheetRows()
  );
}

async function httpReadSheetRows(): Promise<string[][]> {
  const creds = resolveServiceAccountCredentials();
  if (!creds) {
    throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID');
  }

  const token = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
  const range = encodeURIComponent(`${escapeSheetNameForA1(creds.sheetName)}!A:ZZ`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    creds.spreadsheetId
  )}/values/${range}`;

  const res = await axios.get<{ values?: string[][] }>(url, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 25000,
  });

  return Array.isArray(res.data?.values) ? res.data.values : [];
}

/** Đọc một số vùng (ví dụ "1:1", "J2:J") của một tab bất kỳ trong cùng Google Sheet. */
export function readSheetRanges(sheetName: string, ranges: string[]): Promise<string[][][]> {
  return withSheetsRetry(true, async () => {
    if (testTransportOverride) {
      return testTransportOverride.readSheetRanges
        ? testTransportOverride.readSheetRanges(sheetName, ranges)
        : ranges.map(() => []);
    }
    const creds = resolveServiceAccountCredentials();
    if (!creds) {
      throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID');
    }
    const token = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
    const query = ranges
      .map((range) => `ranges=${encodeURIComponent(`${escapeSheetNameForA1(sheetName)}!${range}`)}`)
      .join('&');
    const res = await axios.get<{ valueRanges?: Array<{ values?: string[][] }> }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        creds.spreadsheetId
      )}/values:batchGet?${query}`,
      { headers: { Authorization: `Bearer ${token}` }, timeout: 25000 }
    );
    return ranges.map((_, index) => res.data?.valueRanges?.[index]?.values || []);
  });
}

// Mỗi lần gọi batchUpdate chỉ tính là 1 yêu cầu ghi, dù chứa nhiều ô.
const BATCH_UPDATE_CHUNK = 5000;

export async function batchUpdateCells(updates: SheetCellUpdate[]): Promise<void> {
  for (let i = 0; i < updates.length; i += BATCH_UPDATE_CHUNK) {
    const chunk = updates.slice(i, i + BATCH_UPDATE_CHUNK);
    await withSheetsRetry(true, () =>
      testTransportOverride ? testTransportOverride.batchUpdateCells(chunk) : httpBatchUpdateCells(chunk)
    );
  }
}

async function httpBatchUpdateCells(updates: SheetCellUpdate[]): Promise<void> {
  const creds = resolveServiceAccountCredentials();
  if (!creds) {
    throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID');
  }

  const token = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    creds.spreadsheetId
  )}/values:batchUpdate`;

  await axios.post(
    url,
    { valueInputOption: 'USER_ENTERED', data: updates },
    { headers: { Authorization: `Bearer ${token}` }, timeout: 25000 }
  );
}

/** Thêm nhiều dòng vào cuối Sheet trong một yêu cầu duy nhất. */
export async function appendSheetRows(rows: any[][]): Promise<void> {
  if (rows.length === 0) return;
  await withSheetsRetry(false, () =>
    testTransportOverride ? testTransportOverride.appendSheetRows(rows) : httpAppendSheetRows(rows)
  );
}

async function httpAppendSheetRows(rows: any[][]): Promise<void> {
  const creds = resolveServiceAccountCredentials();
  if (!creds) {
    throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID');
  }

  const token = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
  const range = encodeURIComponent(`${escapeSheetNameForA1(creds.sheetName)}!A1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    creds.spreadsheetId
  )}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  await axios.post(
    url,
    { values: rows },
    {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 25000,
    }
  );
}

interface DeleteTarget {
  spreadsheetId: string;
  sheetId: number;
  token: string;
}

/**
 * Tra sheetId của tab theo tên ở mỗi lần xoá, không lưu đệm: nếu tab bị đổi tên
 * và một tab mới mang tên cũ, lệnh xoá vẫn nhắm đúng tab đang có tên đó.
 */
async function resolveDeleteTarget(): Promise<DeleteTarget> {
  const creds = resolveServiceAccountCredentials();
  if (!creds) {
    throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID');
  }

  const token = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    creds.spreadsheetId
  )}?fields=sheets(properties(sheetId,title))`;
  const res = await axios.get<{
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(url, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 25000,
  });

  const found = (res.data?.sheets || []).find(
    (s) => s?.properties?.title === creds.sheetName
  );
  const sheetId = found?.properties?.sheetId;
  if (typeof sheetId !== 'number') {
    throw new Error(`Không tìm thấy tab "${creds.sheetName}" trong Google Sheet`);
  }
  return { spreadsheetId: creds.spreadsheetId, sheetId, token };
}

/**
 * Xoá các dòng dữ liệu (>= 2) trên Sheet, theo thứ tự giảm dần để không lệch chỉ số.
 *
 * findRows trả về số dòng cần xoá và được gọi ngay trước mỗi lần gửi lệnh xoá,
 * kể cả lần thử lại sau lỗi 429: người dùng có thể chèn hoặc sắp xếp dòng trên
 * Sheet bất cứ lúc nào, nên số dòng đọc từ trước có thể đã trỏ sang dòng khác.
 * Trả về số dòng đã xoá.
 */
export async function deleteSheetRows(findRows: () => Promise<number[]>): Promise<number> {
  return withSheetsRetry(false, async () => {
    // Tra tab trước khi tìm dòng để khoảng hở giữa lúc đọc và lúc xoá là ngắn nhất
    const target = testTransportOverride ? null : await resolveDeleteTarget();
    const sortedDesc = Array.from(
      new Set((await findRows()).filter((n) => Number.isInteger(n) && n >= 2))
    ).sort((a, b) => b - a);
    if (sortedDesc.length === 0) return 0;

    if (testTransportOverride) {
      await testTransportOverride.deleteSheetRows?.(sortedDesc);
    } else {
      await httpDeleteSheetRows(target as DeleteTarget, sortedDesc);
    }
    return sortedDesc.length;
  });
}

async function httpDeleteSheetRows(target: DeleteTarget, sortedDesc: number[]): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    target.spreadsheetId
  )}:batchUpdate`;

  await axios.post(
    url,
    {
      requests: sortedDesc.map((rowNum) => ({
        deleteDimension: {
          range: {
            sheetId: target.sheetId,
            dimension: 'ROWS',
            startIndex: rowNum - 1,
            endIndex: rowNum,
          },
        },
      })),
    },
    {
      headers: { Authorization: `Bearer ${target.token}` },
      timeout: 25000,
    }
  );
}

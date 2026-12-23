import axios from 'axios';
import { IdeaStatus } from '../models/Idea';
import {
  RacePrizeTierItem,
  RaceScaleTierItem,
  RaceUnitCategory,
} from '../models/RaceConfig';
import {
  buildUnitLookupMap,
  computeScaleFactor,
  DEFAULT_RACE_CONFIG,
  DEFAULT_UNITS_CONFIG,
  normalizeWhitespace,
  RaceConfigDTO,
} from './raceConfigService';

export type UnitCategory = RaceUnitCategory;

export interface RaceUnitMeta {
  name: string;
  hc: number;
  target: number;
  cat: UnitCategory;
}

export interface RaceUnit extends RaceUnitMeta {
  sf: number;
}

// Tuple: [date (YYYY-MM-DD), unit_idx, author, is_kpi (1/0), is_ht (1/0)]
export type RaceIdeaTuple = [string, number, string, 0 | 1, 0 | 1];

export interface RacePublicConfigSummary {
  regulationName: string;
  cutoffDay: number;
  refreshIntervalSeconds: number;
  excludedKpiStatuses: string[];
  // Stored in thousands of VND (k) so public payload stays compact and avoids raw monetary substrings
  prizesK: {
    month: RacePrizeTierItem;
    quarter: RacePrizeTierItem;
    year: RacePrizeTierItem;
  };
  scaleTiers: RaceScaleTierItem[];
}

export interface RaceDataPayload {
  updated_at: string;
  updated_label: string;
  max_idea_date: string;
  total_ideas: number;
  source?: 'gsheet' | 'mongodb';
  fallbackUsed?: boolean;
  unmappedCount?: number;
  config?: RacePublicConfigSummary;
  units: RaceUnit[];
  ideas: RaceIdeaTuple[];
  laborCodes?: Array<0 | 1 | 2>;
}

export interface RawRaceIdeaInput {
  ideaCode?: string;
  submissionDate?: Date | string;
  department?: string;
  fullName?: string;
  status?: IdeaStatus | string;
  laborType?: string;
}

export const UNIT_NORM: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const unit of DEFAULT_UNITS_CONFIG) {
    map[unit.name] = unit.name;
    for (const alias of unit.aliases) {
      map[alias] = unit.name;
    }
  }
  map['Ban Giám đốc'] = 'Ban Giám đốc';
  return map;
})();

export const AUTHOR_ALIASES: Record<string, string> = {
  'Tuấn Tú': 'Nguyễn Tuấn Tú',
};

// 18 Official KPI Units (CT.QĐ.01, effective 05/11/2026)
export const UNITS_META: RaceUnitMeta[] = DEFAULT_UNITS_CONFIG.map((u) => ({
  name: u.name,
  hc: u.hc,
  target: u.target,
  cat: u.cat,
}));

const STATUS_LABELS_VI: Record<string, string> = {
  [IdeaStatus.DE_NGHI_MOI]: 'Đề nghị mới',
  [IdeaStatus.XEM_XET]: 'Xem xét',
  [IdeaStatus.CHO_PHE_DUYET]: 'Chờ phê duyệt',
  [IdeaStatus.TRIEN_KHAI]: 'Triển khai',
  [IdeaStatus.KHONG_PHU_HOP]: 'Không phù hợp',
  [IdeaStatus.LUU_Y_TUONG]: 'Lưu ý tưởng',
  [IdeaStatus.BAO_CAO_A3]: 'Báo cáo A3',
  [IdeaStatus.KHEN_THUONG]: 'Khen thưởng',
  [IdeaStatus.DONE]: 'Hoàn thành',
  [IdeaStatus.REJECTED]: 'Không thành công',
};

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function scaleFactor(hc: number, tiers?: RaceScaleTierItem[]): number {
  return computeScaleFactor(hc, tiers);
}

export function cleanAuthor(
  name?: string | null,
  aliasMap?: Map<string, string>
): string {
  const s = normalizeWhitespace(name);
  if (!s) return '';
  if (aliasMap) {
    return aliasMap.get(s.toLowerCase()) || AUTHOR_ALIASES[s] || s;
  }
  return AUTHOR_ALIASES[s] || s;
}

export function cleanUnit(
  unit?: string | null,
  lookupMap?: Map<string, string>
): string {
  const s = normalizeWhitespace(unit);
  if (!s) return '';
  if (lookupMap) {
    return lookupMap.get(s.toLowerCase()) || s;
  }
  return UNIT_NORM[s] || s;
}

function encodeLaborType(raw?: string | null): 0 | 1 | 2 {
  const s = normalizeWhitespace(raw).toLowerCase();
  if (!s) return 0;
  if (s === 'lao động trực tiếp' || s === 'trực tiếp') return 1;
  if (s === 'lao động gián tiếp' || s === 'gián tiếp') return 2;
  return 0;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function toIsoDateString(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export type SheetDateOrder = 'DMY' | 'MDY';

/** CSV keeps the historical US default. Both CSV consumers must agree. */
export function sheetDateOrder(source: 'published_csv' | 'sheets_api'): SheetDateOrder {
  const order = process.env.GSHEET_DATE_ORDER?.trim().toUpperCase();
  if (!order) return source === 'published_csv' ? 'MDY' : 'DMY';
  if (order === 'DMY' || order === 'MDY') return order;
  throw new Error('GSHEET_DATE_ORDER phải là DMY hoặc MDY');
}

export function parseSheetIsoDate(
  val?: string | null,
  order: SheetDateOrder = sheetDateOrder('published_csv')
): string {
  const s = String(val ?? '').trim();
  if (!s) return '';

  // YYYY-MM-DD (optionally followed by space/T, valid time, and optional timezone)
  const isoMatch = s.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?)?$/i
  );
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (!isValidCalendarDate(y, m, d)) return '';
    if (isoMatch[4] !== undefined) {
      const hh = Number(isoMatch[4]);
      const mm = Number(isoMatch[5]);
      const ss = isoMatch[6] !== undefined ? Number(isoMatch[6]) : 0;
      if (hh > 23 || mm > 59 || ss > 59) return '';
      if (isoMatch[8]) {
        let tz = isoMatch[8].toUpperCase();
        if (tz !== 'Z') {
          const sign = tz[0];
          const digits = tz.slice(1).replace(':', '');
          const oh = Number(digits.slice(0, 2));
          const om = Number(digits.slice(2, 4));
          if (oh > 23 || om > 59) return '';
          tz = `${sign}${digits.slice(0, 2)}:${digits.slice(2, 4) || '00'}`;
        }
        const msPart = isoMatch[7] ? `.${isoMatch[7].slice(0, 3).padEnd(3, '0')}` : '';
        const dt = new Date(
          `${toIsoDateString(y, m, d)}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}${msPart}${tz}`
        );
        if (Number.isNaN(dt.getTime())) return '';
        return new Date(dt.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
      }
    }
    return toIsoDateString(y, m, d);
  }

  // Resolve ambiguous dates using the source order; only fall back for unambiguous dates.
  const partsMatch = s.match(
    /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM|SA|CH))?)?$/i
  );
  if (!partsMatch) return '';

  if (partsMatch[5] !== undefined) {
    const hh = Number(partsMatch[5]);
    const mm = Number(partsMatch[6]);
    const ss = partsMatch[7] !== undefined ? Number(partsMatch[7]) : 0;
    const ampm = partsMatch[8];
    if (ampm ? (hh < 1 || hh > 12) : hh > 23) return '';
    if (mm > 59 || ss > 59) return '';
  }

  const p1 = Number(partsMatch[1]);
  const p2 = Number(partsMatch[3]);
  const y = Number(partsMatch[4]);
  const [m, d] = order === 'MDY' ? [p1, p2] : [p2, p1];
  if (isValidCalendarDate(y, m, d)) return toIsoDateString(y, m, d);
  if (isValidCalendarDate(y, d, m)) return toIsoDateString(y, d, m);
  return '';
}

export function formatVietnamIsoDate(val?: Date | string | null): string {
  if (!val) return '';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymd) {
      return isValidCalendarDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3])) ? trimmed : '';
    }
    const parsed = parseSheetIsoDate(trimmed);
    if (parsed) {
      return parsed;
    }
    if (/^\d{4}-\d{1,2}-\d{1,2}(?:$|[T\s])/.test(trimmed) || /^\d{1,2}[/-]\d{1,2}[/-]\d{4}/.test(trimmed)) {
      return '';
    }
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export function parseCsv(text: string): string[][] {
  const cleanText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (cleanText[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function parseRaceRowsFromCsv(csvText: string): RawRaceIdeaInput[] {
  const table = parseCsv(csvText);
  if (table.length < 2) return [];

  const header = table[0].map((col) => col.trim());
  const idxId = header.indexOf('Mã ý tưởng');
  const idxDate = header.indexOf('Ngày gửi');
  const idxUnit = header.indexOf('Đơn vị');
  const idxAuthor = header.indexOf('Họ và tên');
  const idxStatus = header.indexOf('Trạng thái');
  const idxLabor = header.indexOf('Phân loại lao động');

  if (idxId < 0 || idxDate < 0 || idxUnit < 0) {
    throw new Error('CSV Google Sheet thiếu cột bắt buộc (Mã ý tưởng, Ngày gửi, Đơn vị)');
  }

  const rows: RawRaceIdeaInput[] = [];
  const unreadableDates: string[] = [];
  for (let i = 1; i < table.length; i += 1) {
    const cols = table[i];
    if (!cols || cols.length === 0) continue;

    const ideaCode = String(cols[idxId] ?? '').trim();
    if (!ideaCode) continue;

    const dt = parseSheetIsoDate(cols[idxDate]);
    if (!dt) {
      if (String(cols[idxDate] ?? '').trim()) unreadableDates.push(ideaCode);
      continue;
    }

    rows.push({
      ideaCode,
      submissionDate: dt,
      department: idxUnit >= 0 ? cols[idxUnit] : '',
      fullName: idxAuthor >= 0 ? cols[idxAuthor] : '',
      status: idxStatus >= 0 ? cols[idxStatus] : '',
      laborType: idxLabor >= 0 ? cols[idxLabor] : '',
    });
  }

  if (unreadableDates.length) {
    console.warn(
      `[RACE] Bỏ qua ${unreadableDates.length} dòng có "Ngày gửi" không đọc được: ${unreadableDates.slice(0, 10).join(', ')}`
    );
  }
  return rows;
}

function buildExcludedStatusSet(excludedCodes: string[]): Set<string> {
  const set = new Set<string>();
  for (const code of excludedCodes) {
    const cleaned = normalizeWhitespace(code);
    if (!cleaned) continue;
    set.add(cleaned.toLowerCase());
    const vi = STATUS_LABELS_VI[cleaned];
    if (vi) {
      set.add(vi.toLowerCase());
    }
  }
  return set;
}

export function buildPublicConfigSummary(config: RaceConfigDTO): RacePublicConfigSummary {
  const toK = (tier: RacePrizeTierItem): RacePrizeTierItem => ({
    unit: Math.round((Number(tier.unit) / 1000) * 1000) / 1000,
    ind: Math.round((Number(tier.ind) / 1000) * 1000) / 1000,
    indMin: Math.round((Number(tier.indMin) / 1000) * 1000) / 1000,
  });
  return {
    regulationName: config.regulationName,
    cutoffDay: config.cutoffDay,
    refreshIntervalSeconds: config.refreshIntervalSeconds,
    excludedKpiStatuses: [...config.excludedKpiStatuses],
    prizesK: {
      month: toK(config.prizes.month),
      quarter: toK(config.prizes.quarter),
      year: toK(config.prizes.year),
    },
    scaleTiers: config.scaleTiers.map((t) => ({ ...t })),
  };
}

export function buildRaceDataPayload(
  rawIdeas: RawRaceIdeaInput[],
  now: Date = new Date(),
  config: RaceConfigDTO = DEFAULT_RACE_CONFIG
): RaceDataPayload {
  const units: RaceUnit[] = [];
  const unitIdxMap = new Map<string, number>();

  const activeUnits = config.units.filter((u) => u.active);
  activeUnits.forEach((u, idx) => {
    units.push({
      name: u.name,
      hc: u.hc,
      target: u.target,
      sf: computeScaleFactor(u.hc, config.scaleTiers),
      cat: u.cat,
    });
    unitIdxMap.set(u.name, idx);
  });

  const unitLookupMap = buildUnitLookupMap(config);
  const authorAliasMap = new Map<string, string>();
  for (const alias of config.authorAliases || []) {
    const from = normalizeWhitespace(alias.from).toLowerCase();
    const to = normalizeWhitespace(alias.to);
    if (from && to) {
      authorAliasMap.set(from, to);
    }
  }

  const excludedSet = buildExcludedStatusSet(
    config.excludedKpiStatuses || [IdeaStatus.KHONG_PHU_HOP]
  );

  // Deduplicate by ideaCode (keep latest record if duplicated)
  const byId = new Map<
    string,
    {
      iid: string;
      dt: string;
      unit: string;
      author: string;
      status: string;
      laborCode: 0 | 1 | 2;
    }
  >();

  for (const row of rawIdeas) {
    const iid = String(row.ideaCode ?? '').trim();
    const dt = formatVietnamIsoDate(row.submissionDate);
    if (!iid || !dt) continue;
    byId.set(iid, {
      iid,
      dt,
      unit: cleanUnit(row.department, unitLookupMap),
      author: cleanAuthor(row.fullName, authorAliasMap),
      status: normalizeWhitespace(row.status),
      laborCode: encodeLaborType(row.laborType),
    });
  }

  const sortedRows = Array.from(byId.values()).sort((a, b) => {
    if (a.dt !== b.dt) return a.dt < b.dt ? -1 : 1;
    if (a.iid !== b.iid) return a.iid < b.iid ? -1 : 1;
    return 0;
  });

  const ideas: RaceIdeaTuple[] = [];
  const laborCodes: Array<0 | 1 | 2> = [];
  let hasLaborCodes = false;
  let maxDate = '';
  let unmappedCount = 0;

  for (const item of sortedRows) {
    const uidx = unitIdxMap.get(item.unit);
    if (uidx === undefined) {
      unmappedCount += 1;
      continue;
    }
    const statusLower = item.status.toLowerCase();
    const isKpi: 0 | 1 = excludedSet.has(statusLower) ? 0 : 1;
    const isHt: 0 | 1 =
      item.status === IdeaStatus.DONE || item.status === 'Hoàn thành' ? 1 : 0;
    ideas.push([item.dt, uidx, item.author, isKpi, isHt]);
    laborCodes.push(item.laborCode);
    if (item.laborCode !== 0) hasLaborCodes = true;
    if (item.dt > maxDate) {
      maxDate = item.dt;
    }
  }

  const vnNow = new Date(now.getTime() + VN_OFFSET_MS);
  const yyyy = vnNow.getUTCFullYear();
  const mm = String(vnNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vnNow.getUTCDate()).padStart(2, '0');
  const hh = String(vnNow.getUTCHours()).padStart(2, '0');
  const min = String(vnNow.getUTCMinutes()).padStart(2, '0');

  return {
    updated_at: `${yyyy}-${mm}-${dd} ${hh}:${min}`,
    updated_label: `${hh}:${min} · ${dd}/${mm}/${yyyy}`,
    max_idea_date: maxDate,
    total_ideas: ideas.length,
    unmappedCount,
    config: buildPublicConfigSummary(config),
    units,
    ideas,
    ...(hasLaborCodes ? { laborCodes } : {}),
  };
}

interface RaceDataCacheEntry {
  cacheKey: string;
  payload: RaceDataPayload;
  expiresAt: number;
}

let raceDataCache: RaceDataCacheEntry | null = null;

export function clearRaceDataCache(): void {
  raceDataCache = null;
}

export async function fetchRaceDataFromGoogleSheet(
  csvUrl: string,
  options?: { forceRefresh?: boolean; config?: RaceConfigDTO; cacheTtlMs?: number }
): Promise<RaceDataPayload> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const config = options?.config || DEFAULT_RACE_CONFIG;
  const ttlRaw =
    options?.cacheTtlMs !== undefined
      ? options.cacheTtlMs
      : Number(process.env.RACE_GSHEET_CACHE_TTL_MS);
  const ttlMs = Number.isFinite(ttlRaw) && ttlRaw >= 0 ? ttlRaw : 120000;
  const nowMs = Date.now();
  const cacheKey = `${csvUrl}|${config.updatedAt || 'default'}|${sheetDateOrder('published_csv')}`;

  if (
    !forceRefresh &&
    raceDataCache &&
    raceDataCache.cacheKey === cacheKey &&
    nowMs < raceDataCache.expiresAt
  ) {
    return raceDataCache.payload;
  }

  try {
    const response = await axios.get<string>(csvUrl, {
      responseType: 'text',
      timeout: 25000,
      headers: {
        'User-Agent': 'VICO-Kaizen-Race-Sync/1.0',
      },
      transformResponse: [(data) => data],
    });

    const csvText = typeof response.data === 'string' ? response.data : String(response.data ?? '');
    const trimmedLower = csvText.trimStart().slice(0, 32).toLowerCase();
    if (trimmedLower.startsWith('<!doctype') || trimmedLower.startsWith('<html')) {
      throw new Error('Google Sheet trả về trang HTML thay vì dữ liệu CSV công khai');
    }

    const rawRows = parseRaceRowsFromCsv(csvText);
    const payload: RaceDataPayload = {
      ...buildRaceDataPayload(rawRows, new Date(), config),
      source: 'gsheet',
    };

    raceDataCache = {
      cacheKey,
      payload,
      expiresAt: Date.now() + ttlMs,
    };

    return payload;
  } catch (err) {
    if (!forceRefresh && raceDataCache && raceDataCache.cacheKey === cacheKey) {
      console.warn('[RACE] Google Sheet fetch failed, returning stale cache:', err);
      return raceDataCache.payload;
    }
    throw err;
  }
}

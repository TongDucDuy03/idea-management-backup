import axios from 'axios';
import Idea, { IdeaStatus, RewardCalculationMethod, RewardStatus } from '../models/Idea';
import { buildActorFromRequest, diffIdeaChanges, recordIdeaHistory } from './ideaHistoryService';
import { getRaceConfig } from './raceConfigService';
import { clearRaceDataCache, parseCsv } from './raceDataService';
import {
  appendSheetRows,
  batchUpdateCells,
  columnIndexToA1,
  deleteSheetRows,
  escapeSheetNameForA1,
  getSheetConfigInfo,
  isSheetsWriteConfigured,
  readHeaderFormulas,
  readSheetRows,
  SheetCellUpdate,
} from './googleSheetsClient';

export interface SheetSyncRowResult {
  ideaCode: string;
  status: 'updated' | 'unchanged' | 'not_found' | 'invalid' | 'pending_push';
  updatedFields: string[];
  warnings: string[];
  message: string;
}

export interface SheetBatchSyncSummary {
  source: 'sheets_api' | 'published_csv';
  dryRun: boolean;
  executedAt: string;
  totalRows: number;
  matched: number;
  updated: number;
  unchanged: number;
  notFoundInDb: number;
  /** Ý tưởng có thay đổi trên Web chưa lên được Sheet: bỏ qua để không bị ghi đè */
  skippedPendingPush: number;
  pendingPushSample: string[];
  warningCount: number;
  warningsSample: Array<{ ideaCode: string; warnings: string[] }>;
  changesSample: Array<{ ideaCode: string; fields: string[] }>;
}

const GARBAGE_PLACEHOLDERS = new Set(['*empty*', '#n/a', '#ref!', '#value!', 'n/a', 'null', 'undefined']);

const STATUS_TO_VI: Record<IdeaStatus, string> = {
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

const VI_TO_STATUS: Record<string, IdeaStatus> = Object.entries(STATUS_TO_VI).reduce(
  (acc, [code, label]) => {
    acc[label.toLowerCase()] = code as IdeaStatus;
    acc[code.toLowerCase()] = code as IdeaStatus;
    return acc;
  },
  {} as Record<string, IdeaStatus>
);

const REWARD_STATUS_TO_VI: Record<RewardStatus, string> = {
  [RewardStatus.CHO_KHEN_THUONG_50K]: 'Chờ khen thưởng 50.000đ',
  [RewardStatus.DA_KHEN_THUONG_50K]: 'Đã khen thưởng 50.000đ',
  [RewardStatus.CHO_KHEN_THUONG_20]: 'Chờ khen thưởng 20%',
  [RewardStatus.DA_KHEN_THUONG_20]: 'Đã khen thưởng 20%',
};

const VI_TO_REWARD_STATUS: Record<string, RewardStatus> = Object.entries(REWARD_STATUS_TO_VI).reduce(
  (acc, [code, label]) => {
    acc[label.toLowerCase()] = code as RewardStatus;
    acc[code.toLowerCase()] = code as RewardStatus;
    return acc;
  },
  {} as Record<string, RewardStatus>
);

// Header Vietnamese name -> internal Idea field (excluding immutable identity fields)
export const SHEET_HEADER_TO_FIELD: Record<string, string> = {
  'Họ và tên': 'fullName',
  'Đơn vị': 'department',
  'Ý tưởng': 'idea',
  'Thực trạng': 'solution',
  'Giải pháp': 'benefit',
  'Lợi ích mang lại': 'benefitOutcome',
  'Nguồn lực sử dụng': 'resourcesUsed',
  'Mô tả cách tính': 'calculationDescription',
  'Cơ hội nhân rộng phát triển': 'scalingOpportunity',
  'Trạng thái': 'status',
  'Trạng thái mới': 'status',
  'Tình trạng khen thưởng': 'rewardStatuses',
  'Tình trạng khen thưởng mới': 'rewardStatuses',
  'Phòng ban triển khai': 'implementationDepartment',
  'Ghi chú': 'note',
  'Giá trị làm lợi (VND)': 'benefitValue',
  'Tiền thưởng (VND)': 'rewardAmount',
  'Ngày duyệt khen thưởng': 'rewardApprovalDate',
  'Phương thức tính thưởng': 'rewardCalculationMethod',
  'Trạng thái triển khai': 'implementationStatus',
  'Hạn định hoàn thành (dự kiến)': 'expectedCompletionDate',
  'Hạn dự kiến hoàn thành': 'expectedCompletionDate',
  'Trạng thái duy trì/mở rộng': 'netReserveStatus',
  'Ghi chú lý do Dừng/Hủy': 'reasonNote',
  'Ghi chú lý do (Dừng/Hủy)': 'reasonNote',
  'Phân loại lao động': 'laborType',
  'Ngày ký duyệt': 'signedDate',
  'Ngày ký': 'signedDate',
  'Đã đăng FB': 'fbPosted',
  'Đã đăng Facebook': 'fbPosted',
  'Ngày đăng FB': 'fbPostedDate',
  'Ngày đăng Facebook': 'fbPostedDate',
  'Link bài FB': 'fbPostUrl',
  'Link Facebook': 'fbPostUrl',
};

const FIELD_TO_HEADER: Array<{ field: string; header: string }> = [
  { field: 'ideaCode', header: 'Mã ý tưởng' },
  { field: 'fullName', header: 'Họ và tên' },
  { field: 'department', header: 'Đơn vị' },
  { field: 'idea', header: 'Ý tưởng' },
  { field: 'solution', header: 'Thực trạng' },
  { field: 'benefit', header: 'Giải pháp' },
  { field: 'benefitOutcome', header: 'Lợi ích mang lại' },
  { field: 'resourcesUsed', header: 'Nguồn lực sử dụng' },
  { field: 'calculationDescription', header: 'Mô tả cách tính' },
  { field: 'scalingOpportunity', header: 'Cơ hội nhân rộng phát triển' },
  { field: 'status', header: 'Trạng thái' },
  { field: 'rewardStatuses', header: 'Tình trạng khen thưởng' },
  { field: 'submissionDate', header: 'Ngày gửi' },
  { field: 'implementationDepartment', header: 'Phòng ban triển khai' },
  { field: 'note', header: 'Ghi chú' },
  { field: 'benefitValue', header: 'Giá trị làm lợi (VND)' },
  { field: 'rewardAmount', header: 'Tiền thưởng (VND)' },
  { field: 'rewardApprovalDate', header: 'Ngày duyệt khen thưởng' },
  { field: 'rewardCalculationMethod', header: 'Phương thức tính thưởng' },
  { field: 'implementationStatus', header: 'Trạng thái triển khai' },
  { field: 'expectedCompletionDate', header: 'Hạn định hoàn thành (dự kiến)' },
  { field: 'netReserveStatus', header: 'Trạng thái duy trì/mở rộng' },
  { field: 'reasonNote', header: 'Ghi chú lý do Dừng/Hủy' },
  { field: 'laborType', header: 'Phân loại lao động' },
  { field: 'signedDate', header: 'Ngày ký duyệt' },
  { field: 'fbPosted', header: 'Đã đăng FB' },
  { field: 'fbPostedDate', header: 'Ngày đăng FB' },
  { field: 'fbPostUrl', header: 'Link bài FB' },
];

const SYNC_STATUS_HEADER = 'Trạng thái đồng bộ';
const IMMUTABLE_IDENTITY_FIELDS = new Set(['ideaCode', 'submissionDate', '_id']);
const STRING_FIELDS = new Set([
  'fullName',
  'department',
  'idea',
  'solution',
  'benefit',
  'benefitOutcome',
  'resourcesUsed',
  'calculationDescription',
  'scalingOpportunity',
  'implementationDepartment',
  'note',
  'implementationStatus',
  'netReserveStatus',
  'reasonNote',
]);
const DATE_FIELDS = new Set(['rewardApprovalDate', 'expectedCompletionDate', 'signedDate', 'fbPostedDate']);
const NUMBER_FIELDS = new Set(['benefitValue', 'rewardAmount']);
// Ô trống trên Sheet không được phép xoá các trường nhận diện ý tưởng
const NON_EMPTY_FIELDS: Record<string, string> = {
  fullName: 'Họ và tên',
  department: 'Đơn vị',
  idea: 'Ý tưởng',
};

/**
 * Đọc số tiền theo cả kiểu Việt Nam (1.500.000,5) và kiểu Mỹ (1,500,000.5).
 * Dấu xuất hiện sau cùng (nếu có cả hai) là dấu thập phân; một dấu duy nhất
 * theo sau đúng 3 chữ số được hiểu là phân cách hàng nghìn. Trả về null khi
 * cách nhóm chữ số không hợp lệ thay vì đoán.
 */
export function parseSheetNumber(raw: string): number | null {
  let s = raw.replace(/[\s\u00A0]+/g, ' ').trim();
  if (!s) return null;

  if (s.includes(' ')) {
    const m = s.match(/^(\d{1,3}(?: \d{3})+)([.,]\d+)?$/);
    if (!m) return null;
    s = m[1].replace(/ /g, '') + (m[2] ? '.' + m[2].slice(1) : '');
    return Number(s);
  }

  if (/^\d+$/.test(s)) return Number(s);

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  if (hasDot && hasComma) {
    const dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    const grp = dec === '.' ? ',' : '.';
    const re = new RegExp(`^\\d{1,3}(?:\\${grp}\\d{3})*\\${dec}\\d+$`);
    if (!re.test(s)) return null;
    return Number(s.split(grp).join('').replace(dec, '.'));
  }

  const sep = hasDot ? '.' : hasComma ? ',' : '';
  if (!sep) return null;
  const parts = s.split(sep);
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  if (parts.length > 2) {
    if (parts[0].length > 3 || parts.slice(1).some((p) => p.length !== 3)) return null;
    return Number(parts.join(''));
  }
  if (parts[1].length === 3 && parts[0].length <= 3) return Number(parts.join(''));
  return Number(`${parts[0]}.${parts[1]}`);
}

/** Chặn chèn công thức: chuỗi bắt đầu bằng = + - @ được ghi thành văn bản. */
function neutralizeSheetFormula(value: any): any {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

let lastSyncState: {
  lastBatchPull?: SheetBatchSyncSummary;
  lastPushAt?: string;
  lastPushIdeaCode?: string;
  lastPushError?: string;
  lastWebhookAt?: string;
  lastWebhookIdeaCode?: string;
} = {};

export function getSyncRuntimeState() {
  return { ...lastSyncState };
}

function cleanCellValue(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s || GARBAGE_PLACEHOLDERS.has(s.toLowerCase())) return '';
  return s;
}

function parseFlexibleSheetDate(rawVal: string): Date | null {
  const s = rawVal.trim();
  if (!s) return null;

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return dt;
    }
    return null;
  }

  // DD/MM/YYYY or MM/DD/YYYY
  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:$|\s)/);
  if (slash) {
    const p1 = Number(slash[1]);
    const p2 = Number(slash[2]);
    const y = Number(slash[3]);
    // Prefer DD/MM/YYYY when p1 > 12 or Vietnamese standard format, else check MM/DD/YYYY if p2 > 12
    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    }
    const dt = new Date(Date.UTC(y, month - 1, day));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
      return dt;
    }
    return null;
  }

  return null;
}

function formatDateYmdVn(value: unknown): string {
  if (!value) return '';
  const dt = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(dt.getTime())) return '';
  return new Date(dt.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function formatVnNowLabel(): string {
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const min = String(vn.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${min} ${dd}/${mm}`;
}

export function normalizeIncomingFieldsMap(rawFields: Record<string, any>): Record<string, any> {
  const normalized: Record<string, any> = {};
  for (const [key, val] of Object.entries(rawFields || {})) {
    const trimmedKey = key.trim();
    const mappedField = SHEET_HEADER_TO_FIELD[trimmedKey] || trimmedKey;
    if (IMMUTABLE_IDENTITY_FIELDS.has(mappedField)) continue;
    normalized[mappedField] = val;
  }
  return normalized;
}

export async function applySheetRowToIdea(input: {
  ideaCode: string;
  fields: Record<string, any>;
  editor?: string;
  sourceLabel?: string;
  dryRun?: boolean;
  /** Đồng bộ hàng loạt: ô trống được hiểu là "chưa nhập", không xoá dữ liệu Web. */
  skipBlank?: boolean;
}): Promise<SheetSyncRowResult> {
  const ideaCode = String(input.ideaCode ?? '').trim();
  if (!ideaCode) {
    return {
      ideaCode: '',
      status: 'invalid',
      updatedFields: [],
      warnings: ['Thiếu Mã ý tưởng'],
      message: 'Thiếu Mã ý tưởng',
    };
  }

  const existing = await Idea.findOne({ ideaCode });
  if (!existing) {
    return {
      ideaCode,
      status: 'not_found',
      updatedFields: [],
      warnings: [],
      message: `Không tìm thấy ý tưởng mã ${ideaCode} trên Web`,
    };
  }

  // Thay đổi gần nhất trên Web chưa lên được Sheet: dữ liệu Sheet đang cũ hơn
  // Web, kéo về lúc này sẽ ghi đè bản mới. Chỉ có ý nghĩa khi Web ghi được Sheet.
  if (existing.sheetPushPendingAt && isSheetsWriteConfigured()) {
    return {
      ideaCode,
      status: 'pending_push',
      updatedFields: [],
      warnings: [],
      message: '⚠ Bỏ qua: Web có thay đổi chưa lên Sheet. Admin hãy bấm "Đẩy toàn bộ Web sang Sheet" trước',
    };
  }

  const incoming = normalizeIncomingFieldsMap(input.fields);
  const updateData: Record<string, any> = {};
  const unsetFields: Record<string, 1> = {};
  const warnings: string[] = [];

  for (const [field, rawVal] of Object.entries(incoming)) {
    if (IMMUTABLE_IDENTITY_FIELDS.has(field)) continue;
    if (input.skipBlank && typeof rawVal !== 'boolean' && !cleanCellValue(rawVal)) continue;

    if (STRING_FIELDS.has(field) || NON_EMPTY_FIELDS[field]) {
      const cleaned = cleanCellValue(rawVal);
      if (!cleaned && NON_EMPTY_FIELDS[field]) {
        warnings.push(`Không được để trống ${NON_EMPTY_FIELDS[field]}`);
        continue;
      }
      if (cleaned !== String((existing as any)[field] ?? '').trim()) {
        updateData[field] = cleaned;
      }
      continue;
    }

    if (field === 'status') {
      const cleaned = cleanCellValue(rawVal);
      if (!cleaned) continue;
      const mapped = VI_TO_STATUS[cleaned.toLowerCase()];
      if (!mapped) {
        warnings.push(`Trạng thái không hợp lệ: "${cleaned}"`);
      } else if (mapped !== existing.status) {
        updateData.status = mapped;
      }
      continue;
    }

    if (field === 'laborType') {
      const cleaned = cleanCellValue(rawVal).toLowerCase();
      let nextLabor = '';
      if (!cleaned) {
        nextLabor = '';
      } else if (cleaned === 'trực tiếp' || cleaned === 'lao động trực tiếp') {
        nextLabor = 'Lao động trực tiếp';
      } else if (cleaned === 'gián tiếp' || cleaned === 'lao động gián tiếp') {
        nextLabor = 'Lao động gián tiếp';
      } else {
        warnings.push(`Phân loại lao động không hợp lệ: "${rawVal}"`);
        continue;
      }
      if (nextLabor !== String((existing as any).laborType ?? '')) {
        updateData.laborType = nextLabor;
      }
      continue;
    }

    if (field === 'rewardCalculationMethod') {
      const cleaned = cleanCellValue(rawVal);
      if (!cleaned) {
        if (existing.rewardCalculationMethod) {
          unsetFields.rewardCalculationMethod = 1;
        }
        continue;
      }
      const lower = cleaned.toLowerCase();
      let nextMethod: RewardCalculationMethod | undefined;
      if (lower === 'tính được 20%' || lower === 'percent_20') {
        nextMethod = RewardCalculationMethod.PERCENT_20;
      } else if (lower === 'tính bằng công cụ' || lower === 'tool_based') {
        nextMethod = RewardCalculationMethod.TOOL_BASED;
      }
      if (!nextMethod) {
        warnings.push(`Phương thức tính thưởng không hợp lệ: "${cleaned}"`);
      } else if (nextMethod !== existing.rewardCalculationMethod) {
        updateData.rewardCalculationMethod = nextMethod;
      }
      continue;
    }

    if (field === 'rewardStatuses') {
      const cleaned = cleanCellValue(rawVal);
      const nextList: RewardStatus[] = [];
      if (cleaned) {
        const parts = cleaned
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        let hasInvalid = false;
        for (const p of parts) {
          const found = VI_TO_REWARD_STATUS[p.toLowerCase()];
          if (!found) {
            warnings.push(`Tình trạng khen thưởng không hợp lệ: "${p}"`);
            hasInvalid = true;
          } else if (!nextList.includes(found)) {
            nextList.push(found);
          }
        }
        if (hasInvalid && nextList.length === 0) continue;
      }
      const prevSorted = [...(existing.rewardStatuses || [])].sort().join(',');
      const nextSorted = [...nextList].sort().join(',');
      if (prevSorted !== nextSorted) {
        updateData.rewardStatuses = nextList;
      }
      continue;
    }

    if (NUMBER_FIELDS.has(field)) {
      const cleaned = cleanCellValue(rawVal);
      if (!cleaned) {
        if (Number((existing as any)[field] || 0) !== 0) {
          updateData[field] = 0;
        }
        continue;
      }
      const num = parseSheetNumber(cleaned);
      if (num === null || !Number.isFinite(num) || num < 0) {
        warnings.push(`Giá trị số không hợp lệ ở ${field}: "${cleaned}"`);
      } else if (num !== Number((existing as any)[field] || 0)) {
        updateData[field] = num;
      }
      continue;
    }

    if (DATE_FIELDS.has(field)) {
      const cleaned = cleanCellValue(rawVal);
      if (!cleaned) {
        if ((existing as any)[field]) {
          updateData[field] = null;
        }
        continue;
      }
      const parsedDate = parseFlexibleSheetDate(cleaned);
      if (!parsedDate) {
        warnings.push(`Ngày không đúng định dạng (DD/MM/YYYY hoặc YYYY-MM-DD) ở ${field}: "${cleaned}"`);
      } else {
        const prevYmd = formatDateYmdVn((existing as any)[field]);
        const nextYmd = formatDateYmdVn(parsedDate);
        if (prevYmd !== nextYmd) {
          updateData[field] = parsedDate;
        }
      }
      continue;
    }

    if (field === 'fbPosted') {
      let nextFb: boolean;
      if (typeof rawVal === 'boolean') {
        nextFb = rawVal;
      } else {
        const cleaned = cleanCellValue(rawVal).toLowerCase();
        if (!cleaned || ['chưa', 'chưa đăng', 'không', 'false', '0', 'no'].includes(cleaned)) {
          nextFb = false;
        } else if (['có', 'đã đăng', 'true', '1', 'x', 'yes'].includes(cleaned)) {
          nextFb = true;
        } else {
          warnings.push(`Giá trị Đã đăng FB không hợp lệ: "${rawVal}"`);
          continue;
        }
      }
      if (nextFb !== Boolean(existing.fbPosted)) {
        updateData.fbPosted = nextFb;
      }
      continue;
    }

    if (field === 'fbPostUrl') {
      const cleaned = cleanCellValue(rawVal);
      if (!cleaned) {
        if (existing.fbPostUrl) {
          updateData.fbPostUrl = '';
        }
        continue;
      }
      try {
        const u = new URL(cleaned);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          warnings.push(`Link bài FB phải bắt đầu bằng http:// hoặc https://`);
          continue;
        }
      } catch {
        warnings.push(`Link bài FB không hợp lệ: "${cleaned}"`);
        continue;
      }
      if (cleaned !== String(existing.fbPostUrl || '')) {
        updateData.fbPostUrl = cleaned;
      }
    }
  }

  // Auto-fill fbPostedDate if fbPosted flipped to true and no date exists yet
  if (
    updateData.fbPosted === true &&
    !updateData.fbPostedDate &&
    !existing.fbPostedDate
  ) {
    updateData.fbPostedDate = new Date();
  }

  const previewAfter: Record<string, any> = { ...existing.toObject(), ...updateData };
  for (const key of Object.keys(unsetFields)) {
    delete previewAfter[key];
  }
  const changes = diffIdeaChanges(existing, previewAfter);

  if (changes.length === 0 && Object.keys(updateData).length === 0 && Object.keys(unsetFields).length === 0) {
    return {
      ideaCode,
      status: 'unchanged',
      updatedFields: [],
      warnings,
      message: warnings.length > 0 ? warnings.join('; ') : 'Không có thay đổi',
    };
  }

  const updatedFields = Object.keys(updateData).concat(Object.keys(unsetFields));
  if (!input.dryRun) {
    const editorName = cleanCellValue(input.editor) || 'Google Sheet';
    const updateQuery: any = {
      ...updateData,
      updatedAt: new Date(),
      updatedBy: editorName,
    };
    if (Object.keys(unsetFields).length > 0) {
      updateQuery.$unset = unsetFields;
    }
    await Idea.findByIdAndUpdate(existing._id, updateQuery, { new: true, runValidators: true });
    clearRaceDataCache();

    await recordIdeaHistory({
      ideaId: existing._id,
      ideaCode: existing.ideaCode,
      action: 'gsheet_sync',
      source: 'gsheet_sync',
      actor: {
        username: editorName,
        role: 'system',
      },
      changes,
      summary: `${input.sourceLabel || 'Đồng bộ từ Google Sheet'} (${changes.length} trường)`,
    });
  }

  return {
    ideaCode,
    status: 'updated',
    updatedFields,
    warnings,
    message: `✓ Đã đồng bộ (${updatedFields.length} trường)${warnings.length ? ` · ⚠ ${warnings.join('; ')}` : ''}`,
  };
}

function formatIdeaFieldForSheet(idea: Record<string, any>, field: string): any {
  return neutralizeSheetFormula(formatIdeaFieldValue(idea, field));
}

function formatIdeaFieldValue(idea: Record<string, any>, field: string): any {
  const val = idea[field];
  if (field === 'status') {
    return STATUS_TO_VI[val as IdeaStatus] || val || '';
  }
  if (field === 'rewardStatuses') {
    if (!Array.isArray(val) || val.length === 0) return '';
    return val.map((s) => REWARD_STATUS_TO_VI[s as RewardStatus] || s).join(', ');
  }
  if (field === 'rewardCalculationMethod') {
    if (val === RewardCalculationMethod.PERCENT_20) return 'Tính được 20%';
    if (val === RewardCalculationMethod.TOOL_BASED) return 'Tính bằng công cụ';
    return '';
  }
  if (field === 'fbPosted') {
    if (val === true) return 'Đã đăng';
    if (val === false) return 'Chưa đăng';
    return '';
  }
  if (
    field === 'submissionDate' ||
    field === 'rewardApprovalDate' ||
    field === 'expectedCompletionDate' ||
    field === 'signedDate' ||
    field === 'fbPostedDate'
  ) {
    return formatDateYmdVn(val);
  }
  if (field === 'benefitValue' || field === 'rewardAmount') {
    const num = Number(val);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }
  return val ?? '';
}

function buildRowFromHeader(
  header: string[],
  idea: Record<string, any>,
  syncStatusText?: string,
  formulaCols?: Set<number>
): any[] {
  const seenFields = new Set<string>();
  return header.map((colRaw, colIdx) => {
    const col = String(colRaw || '').trim();
    // Tuyệt đối không ghi vào cột có công thức mảng ở dòng 1 (tránh lỗi #REF! khi Google bung ARRAYFORMULA/VSTACK)
    if (formulaCols?.has(colIdx)) {
      return null;
    }
    if (col === SYNC_STATUS_HEADER) {
      return syncStatusText || `✓ Web ${formatVnNowLabel()}`;
    }
    const directField = col === 'Mã ý tưởng' ? 'ideaCode' : col === 'Ngày gửi' ? 'submissionDate' : SHEET_HEADER_TO_FIELD[col];
    if (!directField) return null;
    // Avoid overwriting duplicate formula columns later in the sheet (e.g. col 28 "Ý tưởng" cleaned)
    if (seenFields.has(directField)) return null;
    seenFields.add(directField);
    return formatIdeaFieldForSheet(idea, directField);
  });
}

/** Ô cần ghi cho một dòng đã có: chỉ các cột được ánh xạ, không đụng cột công thức. */
function buildRowUpdates(
  header: string[],
  sheetRef: string,
  rowNum: number,
  idea: Record<string, any>,
  syncStamp: string,
  formulaCols?: Set<number>
): SheetCellUpdate[] {
  const seenFields = new Set<string>();
  const updates: SheetCellUpdate[] = [];
  header.forEach((col, colIdx) => {
    if (formulaCols?.has(colIdx)) return;
    const range = `${sheetRef}!${columnIndexToA1(colIdx)}${rowNum}`;
    if (col === SYNC_STATUS_HEADER) {
      updates.push({ range, values: [[syncStamp]] });
      return;
    }
    const mappedField = col === 'Ngày gửi' ? 'submissionDate' : SHEET_HEADER_TO_FIELD[col];
    if (!mappedField || mappedField === 'ideaCode' || seenFields.has(mappedField)) return;
    seenFields.add(mappedField);
    updates.push({ range, values: [[formatIdeaFieldForSheet(idea, mappedField)]] });
  });
  return updates;
}

/**
 * Ghi một loạt ý tưởng sang Sheet với số lần gọi API tối thiểu: đọc Sheet 1 lần,
 * cập nhật mọi dòng đã có trong 1 lần, thêm mọi dòng mới trong 1 lần.
 * Ý tưởng đã xoá trên Web sẽ xoá hẳn dòng tương ứng trên Sheet (không bao giờ
 * đụng dòng tiêu đề 1), thực hiện sau khi cập nhật/thêm theo thứ tự dòng giảm dần.
 */
async function writeIdeasToSheet(
  ideas: Array<Record<string, any>>,
  deletedCodes: string[] = []
): Promise<{ updatedRows: number; appendedRows: number; deletedRows: number }> {
  const cfg = getSheetConfigInfo();
  const sheetRef = escapeSheetNameForA1(cfg.sheetName);
  const [rows, headerFormulas] = await Promise.all([
    readSheetRows(),
    readHeaderFormulas().catch(() => [] as string[]),
  ]);

  const formulaCols = new Set<number>();
  headerFormulas.forEach((rawFormula, idx) => {
    if (String(rawFormula || '').trim().startsWith('=')) {
      formulaCols.add(idx);
    }
  });

  const newRows: any[][] = [];
  let header: string[];
  if (rows.length === 0) {
    header = FIELD_TO_HEADER.map((item) => item.header).concat([SYNC_STATUS_HEADER]);
    newRows.push(header);
  } else {
    header = rows[0].map((h) => String(h || '').trim());
  }

  const codeColIdx = header.indexOf('Mã ý tưởng');
  if (codeColIdx < 0) {
    throw new Error('Google Sheet không có cột "Mã ý tưởng" ở dòng tiêu đề 1');
  }

  const rowMap = new Map<string, number>();
  const deletedSet = new Set(
    deletedCodes.map((c) => String(c || '').trim()).filter(Boolean)
  );
  const deletedRowNumsSet = new Set<number>();

  for (let i = 1; i < rows.length; i += 1) {
    const code = String(rows[i]?.[codeColIdx] ?? '').trim();
    if (!code) continue;
    if (!rowMap.has(code)) rowMap.set(code, i + 1); // 1-based Sheets row index
    if (deletedSet.has(code)) {
      deletedRowNumsSet.add(i + 1);
    }
  }

  const syncStamp = `✓ Web ${formatVnNowLabel()}`;
  const updates: SheetCellUpdate[] = [];
  let updatedRows = 0;
  let appendedRows = 0;
  for (const idea of ideas) {
    const rowNum = rowMap.get(String(idea.ideaCode || '').trim());
    if (rowNum) {
      updates.push(...buildRowUpdates(header, sheetRef, rowNum, idea, syncStamp, formulaCols));
      updatedRows += 1;
    } else {
      newRows.push(buildRowFromHeader(header, idea, syncStamp, formulaCols));
      appendedRows += 1;
    }
  }

  const deletedRowNums = Array.from(deletedRowNumsSet).sort((a, b) => b - a);

  await batchUpdateCells(updates);
  await appendSheetRows(newRows);
  await deleteSheetRows(deletedRowNums);
  return { updatedRows, appendedRows, deletedRows: deletedRowNums.length };
}

function recordPushSuccess(label: string): void {
  lastSyncState.lastPushAt = new Date().toISOString();
  lastSyncState.lastPushIdeaCode = label;
  lastSyncState.lastPushError = undefined;
}

function recordPushError(label: string, err: any): void {
  const apiMsg = err?.response?.data?.error?.message;
  const msg = apiMsg ? `${err?.message || 'HTTP error'} (${apiMsg})` : (err?.message || String(err));
  lastSyncState.lastPushError = msg;
  console.error('[GSHEET_SYNC] Failed to push to Google Sheet:', label, msg);
}

// --- Hàng đợi đẩy Web -> Sheet ---------------------------------------------
// Mọi thao tác ghi Sheet chạy tuần tự trên một hàng đợi (tránh 2 lượt cùng thêm
// một dòng). Các thay đổi đến dồn dập được gom lại thành một lượt ghi.

interface PendingPush {
  snapshot: Record<string, any>;
  markedAt: Date;
}

const pendingPushes = new Map<string, PendingPush>();
const pendingDeletes = new Set<string>();
let flushScheduled = false;
let pushQueue: Promise<unknown> = Promise.resolve();

function runOnPushQueue<T>(job: () => Promise<T>): Promise<T> {
  const run = pushQueue.then(job);
  pushQueue = run.catch(() => undefined);
  return run;
}

function toSnapshot(idea: Record<string, any>): Record<string, any> {
  return typeof idea?.toObject === 'function' ? idea.toObject() : { ...idea };
}

/** Bỏ cờ "chưa lên Sheet" nếu từ lúc đánh dấu tới giờ ý tưởng không bị sửa thêm. */
async function clearPendingFlags(pushes: PendingPush[]): Promise<void> {
  if (pushes.length === 0) return;
  await Idea.bulkWrite(
    pushes.map((p) => ({
      updateOne: {
        filter: { ideaCode: p.snapshot.ideaCode, sheetPushPendingAt: { $lte: p.markedAt } },
        update: { $unset: { sheetPushPendingAt: 1 } },
      },
    }))
  );
}

function scheduleFlush(): void {
  if (flushScheduled) return;
  flushScheduled = true;
  runOnPushQueue(async () => {
    flushScheduled = false;
    const pushes = [...pendingPushes.values()];
    const deletes = [...pendingDeletes];
    pendingPushes.clear();
    pendingDeletes.clear();
    if (pushes.length === 0 && deletes.length === 0) return;

    const label = pushes.length + deletes.length === 1
      ? String(pushes[0]?.snapshot.ideaCode ?? deletes[0])
      : `${pushes.length + deletes.length} ý tưởng`;
    try {
      await writeIdeasToSheet(pushes.map((p) => p.snapshot), deletes);
      await clearPendingFlags(pushes);
      recordPushSuccess(label);
    } catch (err) {
      // Cờ sheetPushPendingAt được giữ lại: lần kéo sau sẽ bỏ qua các ý tưởng này
      recordPushError(label, err);
    }
  });
}

/**
 * Đánh dấu các ý tưởng là "chưa lên Sheet" rồi xếp vào hàng đợi đẩy. Promise
 * trả về khi cờ đã được lưu (việc ghi Sheet chạy nền); không bao giờ reject.
 */
export async function enqueueIdeasPushToSheet(ideas: Array<Record<string, any>>): Promise<void> {
  try {
    if (!isSheetsWriteConfigured()) return;
    const snapshots = ideas.filter(Boolean).map(toSnapshot).filter((s) => s.ideaCode);
    if (snapshots.length === 0) return;

    const markedAt = new Date();
    await Idea.updateMany(
      { ideaCode: { $in: snapshots.map((s) => s.ideaCode) } },
      { $set: { sheetPushPendingAt: markedAt } }
    );
    for (const snapshot of snapshots) {
      pendingPushes.set(snapshot.ideaCode, { snapshot, markedAt });
    }
    scheduleFlush();
  } catch (err) {
    console.error('[GSHEET_SYNC] Failed to queue push to Google Sheet:', err);
  }
}

export function enqueueIdeaPushToSheet(idea: Record<string, any>): Promise<void> {
  return enqueueIdeasPushToSheet([idea]);
}

/** Ý tưởng đã bị xoá trên Web: đánh dấu dòng tương ứng trên Sheet. */
export function enqueueIdeaDeletionOnSheet(ideaCode: string): void {
  const code = String(ideaCode || '').trim();
  if (!code || !isSheetsWriteConfigured()) return;
  pendingPushes.delete(code);
  pendingDeletes.add(code);
  scheduleFlush();
}

export async function waitForPushQueueIdle(): Promise<void> {
  // Một lượt đang chạy có thể xếp thêm lượt mới, nên chờ tới khi hàng đợi đứng yên.
  for (;;) {
    const current = pushQueue;
    await current;
    if (current === pushQueue) return;
  }
}

export async function countPendingSheetPushes(): Promise<number> {
  return Idea.countDocuments({ sheetPushPendingAt: { $ne: null } });
}

export async function pushAllIdeasToSheet(): Promise<{
  totalIdeas: number;
  updatedRows: number;
  appendedRows: number;
}> {
  if (!isSheetsWriteConfigured()) {
    throw new Error('Chưa cấu hình Google Service Account & GSHEET_SYNC_SPREADSHEET_ID để ghi sang Google Sheet');
  }

  return runOnPushQueue(async () => {
    const startedAt = new Date();
    const allIdeas = await Idea.find({}).sort({ submissionDate: 1 }).lean();
    try {
      const { updatedRows, appendedRows } = await writeIdeasToSheet(allIdeas);
      // Mọi ý tưởng đã được ghi với dữ liệu mới nhất tính tới startedAt
      await Idea.updateMany(
        { sheetPushPendingAt: { $lte: startedAt } },
        { $unset: { sheetPushPendingAt: 1 } }
      );
      recordPushSuccess('BATCH_ALL');
      return { totalIdeas: allIdeas.length, updatedRows, appendedRows };
    } catch (err) {
      recordPushError('BATCH_ALL', err);
      throw err;
    }
  });
}

export async function syncSheetToWebBatch(options?: {
  dryRun?: boolean;
  actor?: string;
}): Promise<SheetBatchSyncSummary> {
  const dryRun = Boolean(options?.dryRun);
  let rows: string[][] = [];
  let source: 'sheets_api' | 'published_csv' = 'sheets_api';

  if (isSheetsWriteConfigured()) {
    rows = await readSheetRows();
  } else {
    source = 'published_csv';
    const config = await getRaceConfig();
    const csvUrl = (
      config.gsheetCsvUrl ||
      process.env.RACE_GSHEET_CSV_URL ||
      process.env.GSHEET_CSV_URL ||
      ''
    ).trim();
    if (!csvUrl) {
      throw new Error(
        'Chưa cấu hình Google Service Account hoặc link Google Sheet CSV (RACE_GSHEET_CSV_URL) để đọc dữ liệu'
      );
    }
    const res = await axios.get<string>(csvUrl, {
      responseType: 'text',
      timeout: 25000,
      transformResponse: [(d) => d],
    });
    rows = parseCsv(typeof res.data === 'string' ? res.data : String(res.data ?? ''));
  }

  if (rows.length < 2) {
    const emptySummary: SheetBatchSyncSummary = {
      source,
      dryRun,
      executedAt: new Date().toISOString(),
      totalRows: 0,
      matched: 0,
      updated: 0,
      unchanged: 0,
      notFoundInDb: 0,
      skippedPendingPush: 0,
      pendingPushSample: [],
      warningCount: 0,
      warningsSample: [],
      changesSample: [],
    };
    lastSyncState.lastBatchPull = emptySummary;
    return emptySummary;
  }

  const header = rows[0].map((c) => String(c || '').trim());
  const idxId = header.indexOf('Mã ý tưởng');
  if (idxId < 0) {
    throw new Error('Google Sheet không có cột "Mã ý tưởng" ở dòng tiêu đề 1');
  }

  // First occurrence of each header column wins (ignores cleaned formula mirrors later in the sheet)
  const colIndexByField = new Map<string, number>();
  header.forEach((colName, idx) => {
    const field = SHEET_HEADER_TO_FIELD[colName];
    if (field && !colIndexByField.has(field)) {
      colIndexByField.set(field, idx);
    }
  });

  let matched = 0;
  let updated = 0;
  let unchanged = 0;
  let notFoundInDb = 0;
  let skippedPendingPush = 0;
  const pendingPushSample: string[] = [];
  let warningCount = 0;
  const warningsSample: Array<{ ideaCode: string; warnings: string[] }> = [];
  const changesSample: Array<{ ideaCode: string; fields: string[] }> = [];

  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r];
    const ideaCode = String(cols?.[idxId] ?? '').trim();
    if (!ideaCode) continue;

    const fields: Record<string, any> = {};
    colIndexByField.forEach((colIdx, field) => {
      if (colIdx < cols.length) {
        fields[field] = cols[colIdx];
      }
    });

    const result = await applySheetRowToIdea({
      ideaCode,
      fields,
      editor: options?.actor || 'Google Sheet Batch',
      sourceLabel: 'Đồng bộ hàng loạt từ Google Sheet',
      dryRun,
      skipBlank: true,
    });

    if (result.status === 'not_found') {
      notFoundInDb += 1;
    } else if (result.status === 'pending_push') {
      matched += 1;
      skippedPendingPush += 1;
      if (pendingPushSample.length < 30) pendingPushSample.push(ideaCode);
    } else {
      matched += 1;
      if (result.status === 'updated') {
        updated += 1;
        if (changesSample.length < 30) {
          changesSample.push({ ideaCode, fields: result.updatedFields });
        }
      } else {
        unchanged += 1;
      }
    }

    if (result.warnings.length > 0) {
      warningCount += result.warnings.length;
      if (warningsSample.length < 30) {
        warningsSample.push({ ideaCode, warnings: result.warnings });
      }
    }
  }

  const summary: SheetBatchSyncSummary = {
    source,
    dryRun,
    executedAt: new Date().toISOString(),
    totalRows: matched + notFoundInDb,
    matched,
    updated,
    unchanged,
    notFoundInDb,
    skippedPendingPush,
    pendingPushSample,
    warningCount,
    warningsSample,
    changesSample,
  };

  if (!dryRun) {
    lastSyncState.lastBatchPull = summary;
  }
  return summary;
}

export function markWebhookReceived(ideaCode: string): void {
  lastSyncState.lastWebhookAt = new Date().toISOString();
  lastSyncState.lastWebhookIdeaCode = ideaCode;
}

export function generateAppsScriptTemplate(apiBaseUrl: string): string {
  const endpoint = `${apiBaseUrl.replace(/\/$/, '')}/api/sync/sheet-to-web`;
  return `/**
 * VICO KAIZEN — Đồng bộ 2 chiều Google Sheet <-> Hệ thống Web
 * File riêng: VicoWebSync.gs (KHÔNG ghi đè code cũ trong Apps Script)
 *
 * Cách cài đặt:
 * 1. Trong Apps Script bấm dấu "+" cạnh Files > Script, đặt tên "VicoWebSync", dán toàn bộ mã này vào.
 * 2. Để thêm menu vào thanh công cụ mà không đụng hàm onOpen() cũ:
 *    Thêm 1 dòng  addVicoWebSyncMenu_();  vào cuối hàm onOpen() hiện có của bạn.
 * 3. Vào Project Settings (bánh răng) > Script Properties, thêm 2 biến:
 *    - SYNC_ENDPOINT = ${endpoint}
 *    - SYNC_SECRET   = <Giá trị GSHEET_SYNC_SECRET trong backend/.env>
 * 4. Vào Triggers (đồng hồ) > Add Trigger:
 *    - Function: onEditSync | Event source: From spreadsheet | Event type: On edit
 */

var SYNC_SHEET_NAME = '${getSheetConfigInfo().sheetName}';
var QDCT_SHEET_NAME = 'QĐ-CT';
var IGNORED_HEADERS = { 'Mã ý tưởng': true, 'Ngày gửi': true, 'Trạng thái đồng bộ': true };

function addVicoWebSyncMenu_() {
  SpreadsheetApp.getUi()
    .createMenu('🔄 Đồng bộ Web Kaizen')
    .addItem('Đồng bộ dòng đang chọn về Web', 'syncSelectedRows')
    .addItem('Đồng bộ toàn bộ bảng về Web', 'syncAllRows')
    .addToUi();
}

function getSyncConfig_() {
  var props = PropertiesService.getScriptProperties();
  var endpoint = props.getProperty('SYNC_ENDPOINT');
  var secret = props.getProperty('SYNC_SECRET');
  if (!endpoint || !secret) {
    throw new Error('Chưa khai báo SYNC_ENDPOINT hoặc SYNC_SECRET trong Script Properties');
  }
  return { endpoint: endpoint, secret: secret };
}

function onEditSync(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var sheetName = sheet.getName();

  if (sheetName === QDCT_SHEET_NAME) {
    handleQdctEdit_(sheet, e);
    return;
  }
  if (sheetName !== SYNC_SHEET_NAME) return;

  var startRow = e.range.getRow();
  var numRows = e.range.getNumRows();
  if (startRow + numRows - 1 < 2) return;

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idCol = headers.indexOf('Mã ý tưởng') + 1;
  if (idCol <= 0) return;
  var statusCol = headers.indexOf('Trạng thái đồng bộ') + 1;

  var startCol = e.range.getColumn();
  var numCols = e.range.getNumColumns();
  var editor = (e.user && e.user.getEmail()) ? e.user.getEmail() : 'Google Sheet User';

  var payloadRows = [];
  for (var r = Math.max(2, startRow); r < startRow + numRows; r++) {
    var ideaCode = String(sheet.getRange(r, idCol).getValue() || '').trim();
    if (!ideaCode) continue;
    var fields = {};
    var hasField = false;
    for (var c = startCol; c < startCol + numCols; c++) {
      var colName = String(headers[c - 1] || '').trim();
      if (!colName || IGNORED_HEADERS[colName] || fields.hasOwnProperty(colName)) continue;
      fields[colName] = sheet.getRange(r, c).getDisplayValue();
      hasField = true;
    }
    if (hasField) {
      payloadRows.push({ row: r, ideaCode: ideaCode, fields: fields });
    }
  }

  if (payloadRows.length === 0) return;
  sendRowsToWeb_(sheet, statusCol, editor, payloadRows);
}

function handleQdctEdit_(sheet, e) {
  var startRow = e.range.getRow();
  var numRows = e.range.getNumRows();
  if (startRow + numRows - 1 < 2) return;

  var startCol = e.range.getColumn();
  var endCol = startCol + e.range.getNumColumns() - 1;
  var editor = (e.user && e.user.getEmail()) ? e.user.getEmail() : 'Google Sheet (QĐ-CT)';
  var todayYmd = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  var payloadRows = [];

  for (var r = Math.max(2, startRow); r < startRow + numRows; r++) {
    var ideaCode = String(sheet.getRange(r, 2).getValue() || '').trim(); // Cột B: Mã ý tưởng
    if (!ideaCode) continue;
    var fields = {};
    var hasField = false;

    // Cột L (12): Tình trạng -> "Đã ký" | Cột U (21): Ngày Ký thưởng
    if (startCol <= 12 && endCol >= 12) {
      if (String(sheet.getRange(r, 12).getDisplayValue() || '').trim() === 'Đã ký') {
        fields['Ngày ký duyệt'] = todayYmd;
        hasField = true;
      }
    }
    if (startCol <= 21 && endCol >= 21) {
      var signVal = String(sheet.getRange(r, 21).getDisplayValue() || '').trim();
      fields['Ngày ký duyệt'] = signVal;
      hasField = true;
    }

    // Cột Q (17): Tình trạng đăng bài -> "Đã đăng" | Cột V (22): Ngày Đăng bài
    if (startCol <= 17 && endCol >= 17) {
      var postStatus = String(sheet.getRange(r, 17).getDisplayValue() || '').trim();
      if (postStatus === 'Đã đăng') {
        fields['Đã đăng FB'] = 'Đã đăng';
        fields['Ngày đăng FB'] = todayYmd;
        hasField = true;
      } else if (postStatus === '' || postStatus === 'Chưa đăng') {
        fields['Đã đăng FB'] = 'Chưa đăng';
        hasField = true;
      }
    }
    if (startCol <= 22 && endCol >= 22) {
      var postVal = String(sheet.getRange(r, 22).getDisplayValue() || '').trim();
      fields['Ngày đăng FB'] = postVal;
      if (postVal) fields['Đã đăng FB'] = 'Đã đăng';
      hasField = true;
    }

    if (hasField) {
      payloadRows.push({ row: r, ideaCode: ideaCode, fields: fields });
    }
  }

  if (payloadRows.length === 0) return;
  sendRowsToWeb_(sheet, 0, editor, payloadRows);
}

function syncSelectedRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SYNC_SHEET_NAME);
  if (!sheet) return;
  var range = sheet.getActiveRange();
  if (!range) return;
  syncRowRange_(sheet, range.getRow(), range.getRow() + range.getNumRows() - 1);
}

function syncAllRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SYNC_SHEET_NAME);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  syncRowRange_(sheet, 2, lastRow);
}

function syncRowRange_(sheet, fromRow, toRow) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idCol = headers.indexOf('Mã ý tưởng') + 1;
  if (idCol <= 0) return;
  var statusCol = headers.indexOf('Trạng thái đồng bộ') + 1;
  var start = Math.max(2, fromRow);
  var count = toRow - start + 1;
  if (count <= 0) return;

  var displayValues = sheet.getRange(start, 1, count, lastCol).getDisplayValues();
  var payloadRows = [];
  for (var i = 0; i < displayValues.length; i++) {
    var rowVals = displayValues[i];
    var ideaCode = String(rowVals[idCol - 1] || '').trim();
    if (!ideaCode) continue;
    var fields = {};
    var seen = {};
    for (var c = 0; c < headers.length; c++) {
      var colName = String(headers[c] || '').trim();
      if (!colName || IGNORED_HEADERS[colName] || seen[colName]) continue;
      seen[colName] = true;
      // Đồng bộ hàng loạt: bỏ qua ô trống để không xoá dữ liệu trên Web.
      // Muốn xoá một giá trị, hãy xoá trực tiếp ô đó (trigger onEditSync sẽ gửi).
      if (String(rowVals[c] == null ? '' : rowVals[c]).trim() === '') continue;
      fields[colName] = rowVals[c];
    }
    payloadRows.push({ row: start + i, ideaCode: ideaCode, fields: fields });
  }

  for (var idx = 0; idx < payloadRows.length; idx += 50) {
    sendRowsToWeb_(sheet, statusCol, 'Google Sheet Batch', payloadRows.slice(idx, idx + 50));
  }
}

function sendRowsToWeb_(sheet, statusCol, editor, payloadRows) {
  var cfg = getSyncConfig_();
  var res = UrlFetchApp.fetch(cfg.endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-SYNC-SECRET': cfg.secret },
    payload: JSON.stringify({
      editor: editor,
      rows: payloadRows.map(function (item) {
        return { ideaCode: item.ideaCode, fields: item.fields };
      }),
    }),
    muteHttpExceptions: true,
  });

  if (statusCol <= 0) return;
  var data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (err) {}
  var results = data.results || [];
  for (var i = 0; i < payloadRows.length; i++) {
    var msg = results[i] ? results[i].message : ('HTTP ' + res.getResponseCode());
    sheet.getRange(payloadRows[i].row, statusCol).setValue(msg);
  }
}
`;
}

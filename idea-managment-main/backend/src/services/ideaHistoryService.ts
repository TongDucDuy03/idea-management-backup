import { vietnamDay } from './ideaIntegrity';
import mongoose from 'mongoose';
import IdeaHistory, {
  IIdeaHistoryActor,
  IIdeaHistoryChange,
  IIdeaHistoryMetadata,
  IdeaHistoryAction,
  IdeaHistorySource,
} from '../models/IdeaHistory';
import { AuthRequest } from '../middleware/auth';
import { isBase64DataUrl } from './imageStorageService';

export const IDEA_FIELD_LABELS: Record<string, string> = {
  fullName: 'Họ và tên',
  department: 'Đơn vị đề xuất',
  idea: 'Ý tưởng',
  solution: 'Thực trạng',
  benefit: 'Giải pháp',
  status: 'Trạng thái',
  isPaid: 'Đã thanh toán',
  implementationDepartment: 'Phòng ban triển khai',
  implementationDirection: 'Hướng triển khai',
  implementationStatus: 'Trạng thái triển khai',
  expectedCompletionDate: 'Hạn dự kiến hoàn thành',
  netReserveStatus: 'Trạng thái duy trì/mở rộng',
  reasonNote: 'Ghi chú lý do',
  laborType: 'Phân loại lao động',
  signedDate: 'Ngày ký duyệt',
  fbPosted: 'Đã đăng Facebook',
  fbPostedDate: 'Ngày đăng Facebook',
  fbPostUrl: 'Link bài Facebook',
  note: 'Ghi chú',
  benefitValue: 'Giá trị làm lợi',
  rewardAmount: 'Tiền thưởng',
  rewardApprovalDate: 'Ngày duyệt khen thưởng',
  rewardStatuses: 'Tình trạng khen thưởng',
  rewardCalculationMethod: 'Phương thức tính thưởng',
  benefitOutcome: 'Lợi ích mang lại',
  resourcesUsed: 'Nguồn lực sử dụng',
  calculationDescription: 'Mô tả cách tính',
  scalingOpportunity: 'Cơ hội nhân rộng',
  beforeImage: 'Ảnh trước cải tiến',
  afterImage: 'Ảnh sau cải tiến',
};

export const A3_FIELD_LABELS: Record<string, string> = {
  topicTitle: 'A3 - Tên đề tài',
  problemDescription: 'A3 - Mô tả vấn đề',
  currentSituation: 'A3 - Thực trạng hiện tại',
  rootCause: 'A3 - Nguyên nhân gốc',
  targetSituation: 'A3 - Mục tiêu',
  solution: 'A3 - Giải pháp',
  implementationPlan: 'A3 - Kế hoạch triển khai',
  resources: 'A3 - Nguồn lực',
  timeline: 'A3 - Tiến độ',
  responsiblePerson: 'A3 - Người phụ trách',
  expectedResult: 'A3 - Kết quả kỳ vọng',
  actualResult: 'A3 - Kết quả thực tế',
  benefit: 'A3 - Lợi ích',
  cost: 'A3 - Chi phí',
  risk: 'A3 - Rủi ro',
  followUpAction: 'A3 - Hành động tiếp theo',
  lessonsLearned: 'A3 - Bài học kinh nghiệm',
  scalingOpportunity: 'A3 - Cơ hội nhân rộng',
  implementationDepartment: 'A3 - Phòng ban triển khai',
  implementationDate: 'A3 - Ngày triển khai',
  completionDate: 'A3 - Ngày hoàn thành',
  status: 'A3 - Trạng thái báo cáo',
  note: 'A3 - Ghi chú',
};

const DATE_FIELDS = new Set([
  'rewardApprovalDate',
  'expectedCompletionDate',
  'signedDate',
  'fbPostedDate',
  'implementationDate',
  'completionDate',
  'submissionDate',
]);

const NUMBER_FIELDS = new Set(['benefitValue', 'rewardAmount']);
const BOOLEAN_FIELDS = new Set(['isPaid', 'fbPosted']);

function normalizeValue(field: string, value: unknown): any {
  if (BOOLEAN_FIELDS.has(field)) {
    return Boolean(value);
  }

  if (field === 'rewardStatuses') {
    if (!Array.isArray(value) || value.length === 0) return [];
    return [...new Set(value.map((item) => String(item).trim()).filter(Boolean))].sort();
  }

  if (value === null || value === undefined) return null;

  if (DATE_FIELDS.has(field)) {
    if (field === 'rewardApprovalDate' || field === 'submissionDate') {
      const date = value instanceof Date ? value : new Date(String(value));
      return Number.isFinite(date.getTime()) ? date.toISOString() : null;
    }
    return vietnamDay(value);
  }

  if (NUMBER_FIELDS.has(field)) {
    if (typeof value === 'string' && value.trim() === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }

  return value;
}

function areNormalizedEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => item === b[idx]);
  }
  return false;
}

function extractImageRef(doc: Record<string, any> | null | undefined, kind: 'before' | 'after'): string | null {
  if (!doc) return null;
  const pathKey = kind === 'before' ? 'beforeImagePath' : 'afterImagePath';
  const rawKey = kind === 'before' ? 'beforeImage' : 'afterImage';
  const pathVal = typeof doc[pathKey] === 'string' && doc[pathKey].trim() ? doc[pathKey].trim() : null;
  if (pathVal) return pathVal;
  const rawVal = typeof doc[rawKey] === 'string' && doc[rawKey].trim() ? doc[rawKey].trim() : null;
  return rawVal;
}

export function diffIdeaChanges(
  beforeDoc: Record<string, any> | null | undefined,
  afterDoc: Record<string, any> | null | undefined
): IIdeaHistoryChange[] {
  const before = beforeDoc ? (typeof beforeDoc.toObject === 'function' ? beforeDoc.toObject() : beforeDoc) : {};
  const after = afterDoc ? (typeof afterDoc.toObject === 'function' ? afterDoc.toObject() : afterDoc) : {};
  const changes: IIdeaHistoryChange[] = [];

  for (const field of Object.keys(IDEA_FIELD_LABELS)) {
    if (field === 'beforeImage' || field === 'afterImage') continue;
    const oldVal = normalizeValue(field, before[field]);
    const newVal = normalizeValue(field, after[field]);
    if (!areNormalizedEqual(oldVal, newVal)) {
      changes.push({
        field,
        label: IDEA_FIELD_LABELS[field],
        oldValue: oldVal,
        newValue: newVal,
      });
    }
  }

  for (const kind of ['before', 'after'] as const) {
    const field = kind === 'before' ? 'beforeImage' : 'afterImage';
    const oldRef = extractImageRef(before, kind);
    const newRef = extractImageRef(after, kind);
    if (oldRef !== newRef) {
      changes.push({
        field,
        label: IDEA_FIELD_LABELS[field],
        oldValue: oldRef ? 'Có ảnh' : null,
        newValue: newRef ? (oldRef ? 'Đã thay ảnh mới' : 'Đã thêm ảnh') : 'Đã xóa ảnh',
      });
    }
  }

  return changes;
}

export function diffA3Changes(
  beforeDoc: Record<string, any> | null | undefined,
  afterDoc: Record<string, any> | null | undefined
): IIdeaHistoryChange[] {
  const before = beforeDoc ? (typeof beforeDoc.toObject === 'function' ? beforeDoc.toObject() : beforeDoc) : {};
  const after = afterDoc ? (typeof afterDoc.toObject === 'function' ? afterDoc.toObject() : afterDoc) : {};
  const changes: IIdeaHistoryChange[] = [];

  for (const field of Object.keys(A3_FIELD_LABELS)) {
    const oldVal = normalizeValue(field, before[field]);
    const newVal = normalizeValue(field, after[field]);
    if (!areNormalizedEqual(oldVal, newVal)) {
      changes.push({
        field,
        label: A3_FIELD_LABELS[field],
        oldValue: oldVal,
        newValue: newVal,
      });
    }
  }

  return changes;
}

export function sanitizeIdeaSnapshot(doc: Record<string, any> | null | undefined): Record<string, any> {
  if (!doc) return {};
  const raw = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const snapshot: Record<string, any> = { ...raw };
  // Never persist multi-MB base64 strings into IdeaHistory
  for (const imgField of ['beforeImage', 'afterImage']) {
    if (typeof snapshot[imgField] === 'string' && isBase64DataUrl(snapshot[imgField])) {
      delete snapshot[imgField];
    }
  }
  return snapshot;
}

export function buildActorFromRequest(
  req: AuthRequest,
  fallback?: { username: string; role: 'public' | 'system' }
): IIdeaHistoryActor {
  const ip = req.ip || undefined;
  if (req.user) {
    const actor: IIdeaHistoryActor = {
      username: req.user.username || req.user.role || 'admin',
      role: req.user.role,
      ip,
    };
    if (mongoose.Types.ObjectId.isValid(req.user.userId)) {
      actor.userId = new mongoose.Types.ObjectId(req.user.userId);
    }
    return actor;
  }
  return {
    username: fallback?.username || 'Người nộp (công khai)',
    role: fallback?.role || 'public',
    ip,
  };
}

export function buildChangeSummary(
  action: IdeaHistoryAction,
  changes: IIdeaHistoryChange[],
  extra?: string
): string {
  if (action === 'create') {
    return extra || 'Tạo ý tưởng mới';
  }
  if (action === 'delete') {
    return extra || 'Xóa ý tưởng';
  }
  if (action === 'payment_update') {
    const paidChange = changes.find((c) => c.field === 'isPaid');
    if (paidChange) {
      return paidChange.newValue ? 'Đánh dấu đã thanh toán' : 'Hủy trạng thái đã thanh toán';
    }
    return 'Cập nhật trạng thái thanh toán';
  }
  if (action === 'odoo_sync') {
    return extra || 'Đồng bộ trạng thái chi thưởng từ Odoo';
  }
  if (changes.length === 0) {
    return extra || 'Cập nhật ý tưởng';
  }
  const labels = changes.slice(0, 4).map((c) => c.label);
  const suffix = changes.length > 4 ? ` và ${changes.length - 4} trường khác` : '';
  const prefix =
    action === 'import_update'
      ? 'Import Excel cập nhật'
      : action === 'a3_update'
        ? 'Cập nhật báo cáo A3'
        : 'Cập nhật';
  return `${prefix} ${changes.length} trường: ${labels.join(', ')}${suffix}`;
}

export interface RecordIdeaHistoryInput {
  ideaId: mongoose.Types.ObjectId | string;
  ideaCode: string;
  action: IdeaHistoryAction;
  source: IdeaHistorySource;
  actor: IIdeaHistoryActor;
  changes?: IIdeaHistoryChange[];
  summary?: string;
  metadata?: IIdeaHistoryMetadata;
}

export async function recordIdeaHistory(input: RecordIdeaHistoryInput): Promise<void> {
  try {
    const ideaId =
      typeof input.ideaId === 'string' ? new mongoose.Types.ObjectId(input.ideaId) : input.ideaId;
    const changes = input.changes || [];
    const summary = input.summary || buildChangeSummary(input.action, changes);
    await IdeaHistory.create({
      ideaId,
      ideaCode: input.ideaCode,
      action: input.action,
      source: input.source,
      actor: input.actor,
      changes,
      summary,
      metadata: input.metadata,
    });
  } catch (error) {
    console.error('[IDEA_HISTORY] Failed to record history:', error);
  }
}

export async function recordIdeaHistoryBulk(inputs: RecordIdeaHistoryInput[]): Promise<void> {
  if (inputs.length === 0) return;
  try {
    const docs = inputs.map((input) => {
      const ideaId =
        typeof input.ideaId === 'string' ? new mongoose.Types.ObjectId(input.ideaId) : input.ideaId;
      const changes = input.changes || [];
      return {
        ideaId,
        ideaCode: input.ideaCode,
        action: input.action,
        source: input.source,
        actor: input.actor,
        changes,
        summary: input.summary || buildChangeSummary(input.action, changes),
        metadata: input.metadata,
      };
    });
    await IdeaHistory.insertMany(docs, { ordered: false });
  } catch (error) {
    console.error('[IDEA_HISTORY] Failed to bulk record history:', error);
  }
}

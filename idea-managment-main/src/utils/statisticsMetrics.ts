import { Idea, IdeaStatus } from '../types';
import { toVietnamDateStr } from './ideaTextParser';

export const ANONYMOUS_PROPOSER_LABEL = 'Chưa cung cấp tên';

export const APPROVED_CUMULATIVE_STATUSES = new Set<string>([
  'approved',
  IdeaStatus.TRIEN_KHAI,
  IdeaStatus.BAO_CAO_A3,
  IdeaStatus.KHEN_THUONG,
  IdeaStatus.DONE,
]);

export const SUCCESSFUL_IMPL_STATUSES = new Set<string>([
  'Lập báo cáo A3',
  'Phê duyệt khen thưởng',
  'Đã khen thưởng',
]);

export const SUCCESSFUL_IDEA_STATUSES = new Set<string>([
  IdeaStatus.BAO_CAO_A3,
  IdeaStatus.KHEN_THUONG,
  IdeaStatus.DONE,
]);

/** Trả về 'YYYY-MM' theo múi giờ Việt Nam (Asia/Ho_Chi_Minh). */
export function toVietnamYearMonth(value: Date | string | undefined | null): string {
  const dateStr = toVietnamDateStr(value);
  return dateStr ? dateStr.slice(0, 7) : '';
}

/** Chuẩn hóa tên người đề xuất (nhất quán 1 nhãn duy nhất khi ẩn danh). */
export function normalizeProposerName(fullName: string | undefined | null): string {
  const trimmed = (fullName || '').trim();
  return trimmed || ANONYMOUS_PROPOSER_LABEL;
}

/** Ý tưởng được duyệt triển khai theo chuẩn lũy kế (Triển khai + Báo cáo A3 + Khen thưởng + Hoàn thành). */
export function isApprovedForImplementation(idea: Idea): boolean {
  const status = String(idea.status || '');
  return APPROVED_CUMULATIVE_STATUSES.has(status);
}

/** Ý tưởng đạt nghiệm thu thành công (A3 / Phê duyệt khen thưởng / Đã khen thưởng / Hoàn thành). */
export function isSuccessfulOutcome(idea: Idea): boolean {
  const impl = String((idea as any).implementationStatus || '');
  const status = String(idea.status || '');
  return SUCCESSFUL_IMPL_STATUSES.has(impl) || SUCCESSFUL_IDEA_STATUSES.has(status);
}

/** Ý tưởng không đạt nghiệm thu. */
export function isFailedOutcome(idea: Idea): boolean {
  const impl = String((idea as any).implementationStatus || '');
  const status = String(idea.status || '');
  return impl === 'Không đạt' || status === IdeaStatus.REJECTED;
}

/** Ý tưởng đã kết thúc triển khai (nghiệm thu thành công hoặc không đạt). */
export function isImplementedFinalOutcome(idea: Idea): boolean {
  return isSuccessfulOutcome(idea) || isFailedOutcome(idea);
}

/** Ý tưởng đang trong quá trình hoặc đã hoàn tất triển khai (phục vụ báo cáo tổng hợp). */
export function isInOrPastImplementation(idea: Idea): boolean {
  const impl = String((idea as any).implementationStatus || '');
  return (
    impl === 'Đang triển khai' ||
    isApprovedForImplementation(idea) ||
    isSuccessfulOutcome(idea)
  );
}

/**
 * Tỷ lệ triển khai thành công thống nhất (0..100):
 * Thành công / (Thành công + Không đạt) * 100
 */
export function computeSuccessRate(ideas: Idea[]): number {
  const successCount = ideas.filter(isSuccessfulOutcome).length;
  const failCount = ideas.filter(isFailedOutcome).length;
  const denom = successCount + failCount;
  if (denom === 0) return 0;
  return Math.min(100, (successCount / denom) * 100);
}

/**
 * Tỷ lệ hoàn tất trên số được duyệt triển khai (0..100):
 * Đã nghiệm thu (A3/Thưởng/Hoàn thành/Không đạt) / Được duyệt lũy kế * 100
 */
export function computeCompletionOnApprovedRate(implementedFinal: number, approved: number): number {
  if (approved <= 0) return 0;
  return Math.min(100, (implementedFinal / approved) * 100);
}

/** Lấy ngày hôm nay 'YYYY-MM-DD' theo múi giờ Việt Nam. */
export function getVietnamTodayStr(now: Date = new Date()): string {
  return toVietnamDateStr(now);
}

/** Tính 'YYYY-MM-DD' lùi N ngày theo lịch Việt Nam. */
export function shiftVietnamDateStr(daysOffset: number, now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + daysOffset * 86400000);
  return toVietnamDateStr(shifted);
}

/** Hai đầu mốc đều được tính: 7 ngày qua bắt đầu từ hôm nay trừ 6 ngày. */
export function getVietnamTimeRange(timeRange: string, now: Date = new Date()) {
  const offsets: Record<string, number> = { week: -6, month: -29, quarter: -90, year: -365 };
  return {
    dateFrom: shiftVietnamDateStr(offsets[timeRange] ?? 0, now),
    dateTo: getVietnamTodayStr(now),
  };
}

/**
 * Lọc danh sách ý tưởng theo khoảng ngày chuẩn múi giờ Việt Nam (Asia/Ho_Chi_Minh),
 * tránh rớt sổ ca đêm 00:00–06:59 và tránh lệch khi trình duyệt ở múi giờ khác.
 */
export function filterIdeasByVnCriteria(
  ideas: Idea[],
  options: {
    dateFrom?: string;
    dateTo?: string;
    timeRange?: string;
    departmentFilter?: string;
    dateField?: 'submissionDate' | 'rewardApprovalDate';
    now?: Date;
  }
): Idea[] {
  const {
    dateFrom = '',
    dateTo = '',
    timeRange = 'all',
    departmentFilter = 'all',
    dateField = 'submissionDate',
    now = new Date(),
  } = options;

  // Nếu dateFrom > dateTo -> trả về rỗng
  if (dateFrom && dateTo && dateFrom > dateTo) {
    return [];
  }

  let effectiveFrom = dateFrom;
  let effectiveTo = dateTo;

  if (!effectiveFrom && !effectiveTo && timeRange && timeRange !== 'all') {
    const range = getVietnamTimeRange(timeRange, now);
    effectiveFrom = range.dateFrom;
    effectiveTo = range.dateTo;
  }

  return ideas.filter(idea => {
    if (departmentFilter && departmentFilter !== 'all' && idea.department !== departmentFilter) {
      return false;
    }

    const rawDate = (idea as any)[dateField];
    if (dateField === 'rewardApprovalDate' && !rawDate) {
      return false;
    }

    if (effectiveFrom || effectiveTo) {
      const vnDate = toVietnamDateStr(rawDate);
      if (!vnDate) return false;
      if (effectiveFrom && vnDate < effectiveFrom) return false;
      if (effectiveTo && vnDate > effectiveTo) return false;
    }

    return true;
  });
}

import { RewardStatus } from '../models/Idea';

/** Older imported records may not have a Mongoose version yet. */
export function versionFilter(version: number): Record<string, unknown> {
  return version === 0 ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: version };
}

export function isValidVnd(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function hasRewardConflict(statuses: readonly string[]): boolean {
  return (statuses.includes(RewardStatus.CHO_KHEN_THUONG_50K) && statuses.includes(RewardStatus.DA_KHEN_THUONG_50K)) ||
    (statuses.includes(RewardStatus.CHO_KHEN_THUONG_20) && statuses.includes(RewardStatus.DA_KHEN_THUONG_20));
}

/** Calendar date in Vietnam, independent of the server's local timezone. */
export function vietnamDay(value: unknown): string | null {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(String(value));
  const shifted = new Date(date.getTime() + 7 * 3600000);
  return Number.isFinite(shifted.getTime()) ? shifted.toISOString().slice(0, 10) : null;
}

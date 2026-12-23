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

/**
 * Parse an ISO-8601 timestamp strictly (rejecting calendar rollovers like 2026-02-31
 * and invalid clock/offset values) while preserving instant precision (up to ms).
 * Naive timestamps without timezone default to Vietnam time (+07:00).
 */
export function parseStrictIsoTimestamp(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      text
    );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  if (match[4] === undefined) {
    const dt = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00+07:00`);
    return Number.isFinite(dt.getTime()) ? dt : null;
  }

  const hh = Number(match[4]);
  const mm = Number(match[5]);
  const ss = match[6] !== undefined ? Number(match[6]) : 0;
  if (hh > 23 || mm > 59 || ss > 59) return null;

  const msPart = match[7] ? `.${match[7].slice(0, 3).padEnd(3, '0')}` : '';
  let tz = match[8] || '+07:00';
  if (tz !== 'Z') {
    const sign = tz[0];
    const digits = tz.slice(1).replace(':', '');
    const oh = Number(digits.slice(0, 2));
    const om = Number(digits.slice(2, 4));
    if (oh > 23 || om > 59) return null;
    tz = `${sign}${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
  }

  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] ?? '00'}${msPart}${tz}`;
  const dt = new Date(iso);
  return Number.isFinite(dt.getTime()) ? dt : null;
}

/**
 * Neutralize actual spreadsheet formula payloads while preserving Vietnamese
 * bullet lines (e.g. "- Giảm thời gian", "+ Tăng năng suất"), standalone "-",
 * and numeric values.
 */
const SPREADSHEET_FORMULA_RE = /^[\s\t\r]*[=@]|^[\s\t\r]*[+-](?!\s|$)/;

/** Bỏ dấu ' mà các bản xuất Excel cũ đã thêm, để nhập lại không làm đổi nội dung. */
export function unescapeSpreadsheetFormula(value: unknown): unknown {
  return typeof value === 'string' && value[0] === "'" && SPREADSHEET_FORMULA_RE.test(value.slice(1))
    ? value.slice(1)
    : value;
}

export function escapeSpreadsheetFormula(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return SPREADSHEET_FORMULA_RE.test(value) ? `'${value}` : value;
}

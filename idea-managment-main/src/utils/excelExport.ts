const SPREADSHEET_FORMULA_RE = /^[\s\t\r]*[=@]|^[\s\t\r]*[+-](?!\s|$)/;

/**
 * Neutralize spreadsheet formula payloads while preserving Vietnamese bullet lines
 * (e.g. "- Giảm thời gian", "+ Tăng năng suất"), standalone "-", and numbers.
 */
export function escapeSpreadsheetFormula(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return SPREADSHEET_FORMULA_RE.test(value) ? `'${value}` : value;
}

export function hasNumericValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  return Number.isFinite(Number(value));
}

export function formatNullableVnd(value: unknown, withUnit = false): string {
  if (!hasNumericValue(value)) return '—';
  const num = Number(value);
  const formatted = num.toLocaleString('vi-VN');
  return withUnit ? `${formatted}\u00A0đ` : formatted;
}

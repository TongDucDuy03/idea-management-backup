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

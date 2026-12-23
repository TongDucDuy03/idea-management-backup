import { formatNullableVnd, hasNumericValue } from './excelExport';
import {
  formatVietnamDate,
  formatVietnamDateTime,
  parseVietnamDateTimeLocal,
  toVietnamDateTimeLocalValue,
} from './ideaTextParser';

describe('excelExport helpers', () => {
  test('formatNullableVnd distinguishes null/empty from explicit 0', () => {
    expect(hasNumericValue(null)).toBe(false);
    expect(hasNumericValue(undefined)).toBe(false);
    expect(hasNumericValue('')).toBe(false);
    expect(hasNumericValue(0)).toBe(true);
    expect(formatNullableVnd(null)).toBe('—');
    expect(formatNullableVnd(undefined, true)).toBe('—');
    expect(formatNullableVnd('', true)).toBe('—');
    expect(formatNullableVnd(0)).toBe('0');
    expect(formatNullableVnd(0, true)).toBe('0\u00A0đ');
    expect(formatNullableVnd(1500000.5, true)).toBe('1.500.000,5\u00A0đ');
  });
});

describe('Vietnam timezone helpers', () => {
  test('formats dates and datetime-local inputs in Asia/Ho_Chi_Minh', () => {
    expect(formatVietnamDate('2026-12-16T20:00:00.000Z')).toBe('17/12/2026');
    expect(formatVietnamDateTime('2026-12-11T07:30:00.000Z')).toMatch(/14:30.*11\/12\/2026|11\/12\/2026.*14:30/);
    expect(toVietnamDateTimeLocalValue('2026-12-11T07:30:00.000Z')).toBe('2026-12-11T14:30');
    expect(toVietnamDateTimeLocalValue('2026-12-16T17:05:00.000Z')).toBe('2026-12-17T00:05');
    expect(parseVietnamDateTimeLocal('2026-12-11T14:30')?.toISOString()).toBe(
      '2026-12-11T07:30:00.000Z'
    );
  });
});

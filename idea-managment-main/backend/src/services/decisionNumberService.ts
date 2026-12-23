import { columnIndexToA1, readSheetRanges } from './googleSheetsClient';

const CODE_HEADER = 'Mã ý tưởng';
const NUMBER_HEADER = 'Mã QĐ';

/** Lỗi do cấu trúc tab, an toàn để hiển thị cho người dùng. */
export class DecisionSheetLayoutError extends Error {}

export interface DecisionNumberResult {
  decisionNumber: string | null;
  message?: string;
}

const clean = (value: unknown): string => String(value ?? '').normalize('NFC').trim();

/**
 * Tra số quyết định khen thưởng của một ý tưởng ở tab QĐ-CT. Chỉ đọc.
 * Tìm cột theo tên tiêu đề vì người dùng có thể chèn hoặc đổi chỗ cột.
 */
export async function findDecisionNumber(ideaCode: string): Promise<DecisionNumberResult> {
  const sheetName = (process.env.GSHEET_DECISION_SHEET_NAME || '').trim() || 'QĐ-CT';
  const [headerRows] = await readSheetRanges(sheetName, ['1:1']);
  const headers = (headerRows?.[0] || []).map(clean);
  const columnOf = (name: string): string => {
    const index = headers.indexOf(name);
    if (index < 0 || headers.lastIndexOf(name) !== index) {
      throw new DecisionSheetLayoutError(`Tab "${sheetName}" phải có đúng một cột "${name}" ở dòng 1`);
    }
    return columnIndexToA1(index);
  };
  const codeCol = columnOf(CODE_HEADER);
  const numberCol = columnOf(NUMBER_HEADER);
  const [codes, numbers] = await readSheetRanges(sheetName, [
    `${codeCol}2:${codeCol}`,
    `${numberCol}2:${numberCol}`,
  ]);

  const target = clean(ideaCode);
  const found = new Set<string>();
  (codes || []).forEach((row, index) => {
    if (clean(row?.[0]) !== target) return;
    const value = clean(numbers?.[index]?.[0]);
    if (value) found.add(value);
  });

  if (found.size === 1) return { decisionNumber: [...found][0] };
  return {
    decisionNumber: null,
    message: found.size
      ? `Ý tưởng này có nhiều số quyết định (${[...found].join(', ')}). Vui lòng nhập số đúng.`
      : `Chưa có số quyết định của ý tưởng này trong tab "${sheetName}".`,
  };
}

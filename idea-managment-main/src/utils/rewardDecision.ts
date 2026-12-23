import type { jsPDF } from 'jspdf';
import { vndToWords } from './vndWords';

export interface DecisionData {
  decisionNumber: string;
  recipient: string;
  department: string;
  supportUnit: string;
  title: string;
  amount: number;
}

export type DecisionFontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic';

export interface DecisionLine {
  text: string;
  /** mm, tính từ góc trên bên trái trang A4 dọc; y là đường chân chữ. */
  x: number;
  y: number;
  /** pt */
  size: number;
  style: DecisionFontStyle;
  align: 'left' | 'center';
  color?: string;
}

/** Trả về bề rộng chữ theo mm. */
export type MeasureText = (text: string, size: number, style: DecisionFontStyle) => number;

export const DECISION_PAGE = { width: 210, height: 297 };
const DECISION_SUFFIX = '/QĐ-KT';
const RED = '#990000';

const tidy = (value: unknown): string => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

/** Một số quyết định cũ trong Sheet đã kèm sẵn đuôi, ví dụ "75.25/QĐ-KT". */
export function cleanDecisionNumber(value: unknown): string {
  return tidy(value).replace(/\s*\/\s*QĐ-KT$/i, '');
}

export function hasDecisionAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
}

/** Chỉ ghi đơn vị hỗ trợ khi khác phòng của người đề xuất (giống công thức ở tab FR-QĐ1). */
export function defaultSupportUnit(implementationDepartment: unknown, department: unknown): string {
  const unit = tidy(implementationDepartment);
  return unit.length >= 2 && unit !== tidy(department) ? unit : '';
}

/** Trả về dòng ghi tiền thưởng trên A3 nếu không có số nào khớp với ô Tiền thưởng. */
export function rewardTextMismatch(rewardText: string, amount: number): string | null {
  const line = String(rewardText || '').normalize('NFC').split(/\r?\n/)
    .find(row => /thưởng cuối cùng/i.test(row) && /\d/.test(row));
  if (!line) return null;
  const numbers = (line.match(/\d[\d.,]*/g) || [])
    .map(value => Number(value.replace(/[.,]+$/, '').replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '')));
  return numbers.includes(amount) ? null : line.trim();
}

export function decisionFileName(decisionNumber: string, ideaCode: string): string | null {
  // eslint-disable-next-line no-control-regex
  const safe = (value: string) => tidy(value).replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/\s+/g, '_');
  const number = safe(cleanDecisionNumber(decisionNumber));
  const code = safe(ideaCode);
  return number && code ? `${number}_${code}.pdf` : null;
}

function wrap(text: string, maxWidth: number, size: number, style: DecisionFontStyle, measure: MeasureText): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of tidy(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next, size, style) <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    // Một từ dài hơn cả dòng (đường dẫn, mã) thì cắt theo ký tự.
    for (const char of word) {
      if (line && measure(line + char, size, style) > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const LEFT = 19;
const INDENT = 33.5;
const RIGHT = 191;
const CENTER = 105;
const SIGN_CENTER = 127.5;
/** Khối ký giữ nguyên vị trí khi nội dung ngắn để ô ký số không bị lệch. */
const SIGN_TOP = 186;
const SIGN_HEIGHT = 41;
/** Con dấu tròn 30 mm, đè mép trái ô ký như bản mẫu đã ký. */
const SEAL_SIZE = 30;
const SEAL_CENTER = { x: SIGN_CENTER - 20, dy: 18 };

export interface DecisionSeal { x: number; y: number; size: number }

/** Vị trí từng dòng chữ của quyết định, dùng chung cho bản xem trước và PDF. */
export function layoutDecision(data: DecisionData, measure: MeasureText): { lines: DecisionLine[]; seal: DecisionSeal; overflow: boolean } {
  const lines: DecisionLine[] = [];
  const add = (
    text: string, x: number, y: number, style: DecisionFontStyle = 'normal',
    align: 'left' | 'center' = 'left', size = 14, color?: string,
  ) => { if (text) lines.push({ text, x, y, size, style, align, ...(color ? { color } : {}) }); };

  add('CÔNG TY TNHH THẮNG LỢI', 52, 24, 'normal', 'center');
  add('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 146, 24, 'normal', 'center');
  add('======***=====', 52, 31, 'normal', 'center');
  add('Độc lập –Tự do – Hạnh phúc', 146, 31, 'normal', 'center');
  const number = cleanDecisionNumber(data.decisionNumber);
  add('Số:', 25.5, 38);
  add(number, 37, 38, 'bold', 'left', 14, RED);
  add(DECISION_SUFFIX, number ? 37 + measure(number, 14, 'bold') + 1.5 : 60, 38, 'normal', 'left', 14, RED);
  add('Ninh Bình, ngày', 123.5, 45, 'italic');

  add('QUYẾT ĐỊNH KHEN THƯỞNG', CENTER, 57.5, 'bold', 'center', 16);
  add('THÀNH TÍCH XUẤT SẮC', CENTER, 64.5, 'bold', 'center', 16);
  add('GIÁM ĐỐC CÔNG TY TNHH THẮNG LỢI', CENTER, 71.5, 'bold', 'center', 16);

  add('- Căn cứ vào Nội quy lao động của công ty TNHH Thắng Lợi', INDENT, 84.5, 'italic');
  add('- Căn cứ vào Quy chế thi đua khen thưởng của công ty TNHH Thắng Lợi', INDENT, 91.5, 'italic');
  add('- Căn cứ Báo cáo cải tiến A3 ngày', INDENT, 98.5, 'italic');
  add('QUYẾT ĐỊNH', CENTER, 105.5, 'bold', 'center', 16);
  add('ĐIỀU 1 : Biểu dương thành tích cải tiến trước toàn công ty đối với :', LEFT, 112.5, 'bold');

  let y = 119;
  const block = (text: string, x: number, width: number, style: DecisionFontStyle, align: 'left' | 'center') => {
    for (const row of wrap(text, width, 14, style, measure)) {
      add(row, x, y, style, align);
      y += 5.8;
    }
  };
  block([tidy(data.recipient), tidy(data.department)].filter(Boolean).join(' – '), CENTER, RIGHT - LEFT, 'bold', 'center');
  if (tidy(data.supportUnit)) {
    block(`và đơn vị hỗ trợ triển khai: ${tidy(data.supportUnit)}`, CENTER, RIGHT - LEFT, 'bold', 'center');
  }
  y += 1.2;
  block(`Kèm theo số tiền thưởng: ${data.amount.toLocaleString('en-US')} đ (${vndToWords(data.amount)})`,
    INDENT, RIGHT - INDENT, 'normal', 'left');
  y += 1.2;
  block('Vì đã triển khai thành công ý tưởng:', INDENT, RIGHT - INDENT, 'bolditalic', 'left');
  y += 1.2;
  block(data.title, INDENT, RIGHT - INDENT, 'normal', 'left');
  y += 1.2;
  add('ĐIỀU 2:', LEFT, y, 'bold');
  y += 7;
  add('Quyết định này có hiệu lực kể từ ngày ký.', INDENT, y);
  y += 7;
  add('Phòng Cải tiến, phòng KTKT và cá nhân có tên tại điều 1 chịu trách nhiệm thi hành', INDENT, y);
  y += 7;
  add('quyết định này !', LEFT, y);
  y += 7;

  const sign = Math.max(SIGN_TOP, y);
  add('Nơi nhận :', LEFT, sign, 'bold', 'left', 13);
  add('- Như điều 1', LEFT, sign + 6.7, 'normal', 'left', 13);
  add('- P KT-KT', LEFT, sign + 13.2, 'italic', 'left', 13);
  add('- Lưu Odoo', LEFT, sign + 19.7, 'italic', 'left', 13);
  add('GIÁM ĐỐC ĐIỀU HÀNH', SIGN_CENTER, sign, 'bold', 'center', 15);
  add('DƯƠNG VĂN BÌNH', SIGN_CENTER, sign + SIGN_HEIGHT, 'bold', 'center', 15);
  const seal = { x: SEAL_CENTER.x - SEAL_SIZE / 2, y: sign + SEAL_CENTER.dy - SEAL_SIZE / 2, size: SEAL_SIZE };
  return { lines, seal, overflow: sign + SIGN_HEIGHT > DECISION_PAGE.height - 15 };
}

const FONT_NAME = 'Tinos';
const FONT_FILES: Record<DecisionFontStyle, string> = {
  normal: 'Tinos-Regular.ttf',
  bold: 'Tinos-Bold.ttf',
  italic: 'Tinos-Italic.ttf',
  bolditalic: 'Tinos-BoldItalic.ttf',
};

async function loadFont(file: string): Promise<string> {
  const response = await fetch(`${process.env.PUBLIC_URL || ''}/fonts/${file}`);
  const bytes = response.ok ? new Uint8Array(await response.arrayBuffer()) : new Uint8Array();
  // Server có thể trả index.html (mã 200) khi thiếu file: kiểm tra chữ ký TrueType.
  if (bytes.length < 4 || bytes[0] !== 0 || bytes[1] !== 1 || bytes[2] !== 0 || bytes[3] !== 0) {
    throw new Error(`Không tải được font ${file} cho trang quyết định`);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  }
  return binary;
}

/** Thêm trang A4 dọc "Quyết định khen thưởng" bằng chữ thật vào cuối PDF; sealImage là data URL PNG. */
export async function addDecisionPage(pdf: jsPDF, data: DecisionData, sealImage?: string): Promise<void> {
  const styles = Object.keys(FONT_FILES) as DecisionFontStyle[];
  const fonts = await Promise.all(styles.map(style => loadFont(FONT_FILES[style])));
  styles.forEach((style, index) => {
    pdf.addFileToVFS(FONT_FILES[style], fonts[index]);
    pdf.addFont(FONT_FILES[style], FONT_NAME, style);
  });
  const measure: MeasureText = (text, size, style) => {
    pdf.setFont(FONT_NAME, style);
    pdf.setFontSize(size);
    return pdf.getTextWidth(text);
  };
  const { lines, seal, overflow } = layoutDecision(data, measure);
  if (overflow) throw new Error('Nội dung quyết định dài quá một trang. Hãy rút gọn tên cải tiến ở trang 2.');
  pdf.addPage('a4', 'portrait');
  for (const line of lines) {
    pdf.setFont(FONT_NAME, line.style);
    pdf.setFontSize(line.size);
    pdf.setTextColor(line.color || '#000000');
    pdf.text(line.text, line.x, line.y, { align: line.align });
  }
  if (sealImage) pdf.addImage(sealImage, 'PNG', seal.x, seal.y, seal.size, seal.size, undefined, 'FAST');
}

import { vndToWords } from './vndWords';
import {
  addDecisionPage, cleanDecisionNumber, decisionFileName, DecisionData, defaultSupportUnit,
  hasDecisionAmount, layoutDecision, MeasureText, rewardTextMismatch,
} from './rewardDecision';

const measure: MeasureText = (text, size) => text.length * size * 0.45 * 0.3528;
const data: DecisionData = {
  decisionNumber: 'CT26.304', recipient: 'Nguyễn Thị Thử', department: 'Phòng Kinh tế kế toán',
  supportUnit: 'Phòng Cải tiến', title: 'Số hóa liên thông dữ liệu', amount: 800000,
};
const texts = (value: DecisionData) => layoutDecision(value, measure).lines.map(line => line.text);

test.each([
  [800000, 'Tám trăm nghìn đồng'],
  [1155000, 'Một triệu một trăm năm mươi lăm nghìn đồng'],
  [510000, 'Năm trăm mười nghìn đồng'],
  [1005000, 'Một triệu không trăm linh năm nghìn đồng'],
  [21000, 'Hai mươi mốt nghìn đồng'],
  [2000000000, 'Hai tỷ đồng'],
])('reads %d in Vietnamese', (amount, words) => expect(vndToWords(amount)).toBe(words));

test('decision contains the A3 name, amount, recipient and supporting unit', () => {
  const lines = texts(data);
  expect(lines).toEqual(expect.arrayContaining([
    'CT26.304', '/QĐ-KT', 'Nguyễn Thị Thử – Phòng Kinh tế kế toán',
    'và đơn vị hỗ trợ triển khai: Phòng Cải tiến',
    'Kèm theo số tiền thưởng: 800,000 đ (Tám trăm nghìn đồng)', 'Số hóa liên thông dữ liệu',
  ]));
  expect(texts({ ...data, supportUnit: '' }).join('|')).not.toContain('hỗ trợ');
});

test('supporting unit is only shown when it differs from the proposer department', () => {
  expect(defaultSupportUnit('Phòng Cải tiến', 'PX Khuôn')).toBe('Phòng Cải tiến');
  expect(defaultSupportUnit(' PX  Khuôn ', 'PX Khuôn')).toBe('');
  expect(defaultSupportUnit(undefined, 'PX Khuôn')).toBe('');
});

test('old numbers do not repeat the suffix and file names stay valid', () => {
  expect(cleanDecisionNumber('75.25/QĐ-KT')).toBe('75.25');
  expect(texts({ ...data, decisionNumber: '75.25/QĐ-KT' }).filter(text => text.includes('QĐ-KT'))).toEqual(['/QĐ-KT']);
  expect(decisionFileName('CT26.304', 'ABcdef12')).toBe('CT26.304_ABcdef12.pdf');
  expect(decisionFileName('', 'ABcdef12')).toBeNull();
});

test('long titles wrap without losing words and report overflow instead of being cut', () => {
  const title = Array.from({ length: 45 }, (_, i) => `từ${i}`).join(' ');
  const { lines, overflow } = layoutDecision({ ...data, title }, measure);
  expect(overflow).toBe(false);
  expect(lines.map(line => line.text).join(' ')).toContain(title);
  lines.filter(line => line.text.startsWith('từ')).forEach(line =>
    expect(line.x + measure(line.text, line.size, line.style)).toBeLessThanOrEqual(192));
  expect(layoutDecision({ ...data, title: 'dài '.repeat(900) }, measure).overflow).toBe(true);
});

test('signature block does not move when the content is short', () => {
  const y = (value: DecisionData) => layoutDecision(value, measure).lines.find(line => line.text === 'DƯƠNG VĂN BÌNH')!.y;
  expect(y({ ...data, title: 'Ngắn', supportUnit: '' })).toBe(y(data));
});

test('company seal sits left of the signer, between the title and the name, and follows the block down', () => {
  for (const title of ['Ngắn', Array.from({ length: 200 }, () => 'từ').join(' '), Array.from({ length: 330 }, () => 'từ').join(' ')]) {
    const { lines, seal } = layoutDecision({ ...data, title }, measure);
    const find = (text: string) => lines.find(line => line.text === text)!;
    const heading = find('GIÁM ĐỐC ĐIỀU HÀNH');
    const name = find('DƯƠNG VĂN BÌNH');
    expect(seal.size).toBe(30);
    expect(seal.y).toBeGreaterThan(heading.y + 1);
    expect(seal.y + seal.size).toBeLessThan(name.y - 4);
    expect(heading.x - (seal.x + seal.size / 2)).toBeCloseTo(20);
  }
});

test('amount must be a positive integer; A3 text mismatch is reported', () => {
  expect([0, null, undefined, 1000.5, '800000'].some(hasDecisionAmount)).toBe(false);
  expect(hasDecisionAmount(800000)).toBe(true);
  expect(rewardTextMismatch('TỔNG TIỀN THƯỞNG CUỐI CÙNG: 800.000 VNĐ (20.000 × 40 = 800.000 VNĐ)', 800000)).toBeNull();
  expect(rewardTextMismatch('TIỀN THƯỞNG CUỐI CÙNG: 800,000.00 VNĐ', 800000)).toBeNull();
  expect(rewardTextMismatch('💰 TIỀN THƯỞNG CUỐI CÙNG: 375,000 VNĐ', 440000)).toContain('375,000');
  expect(rewardTextMismatch('Không ghi tổng', 440000)).toBeNull();
});

test('a missing font served as index.html is reported before adding a page', async () => {
  const original = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([60, 33, 68, 79, 67]).buffer }) as any;
  const pdf = { addPage: jest.fn() };
  await expect(addDecisionPage(pdf as any, data)).rejects.toThrow('Không tải được font');
  expect(pdf.addPage).not.toHaveBeenCalled();
  global.fetch = original;
});

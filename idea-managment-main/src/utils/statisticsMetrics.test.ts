import { Idea, IdeaStatus } from '../types';
import {
  ANONYMOUS_PROPOSER_LABEL,
  computeCompletionOnApprovedRate,
  computeSuccessRate,
  filterIdeasByVnCriteria,
  isApprovedForImplementation,
  normalizeProposerName,
  toVietnamYearMonth,
} from './statisticsMetrics';

const makeIdea = (overrides: Partial<Idea>): Idea => ({
  _id: 'id-1',
  ideaCode: 'TEST-01',
  fullName: 'Nguyễn Văn A',
  department: 'PX Cơ điện',
  idea: 'Ý tưởng mẫu',
  solution: '',
  benefit: '',
  status: IdeaStatus.DE_NGHI_MOI,
  submissionDate: new Date('2026-12-01T02:00:00.000Z'),
  ...overrides,
});

describe('statisticsMetrics — Single Source of Truth', () => {
  test('counts approvedForImplementation cumulatively across TRIEN_KHAI, BAO_CAO_A3, KHEN_THUONG, DONE', () => {
    const items = [
      makeIdea({ status: IdeaStatus.DE_NGHI_MOI }),
      makeIdea({ status: IdeaStatus.TRIEN_KHAI }),
      makeIdea({ status: IdeaStatus.BAO_CAO_A3 }),
      makeIdea({ status: IdeaStatus.KHEN_THUONG }),
      makeIdea({ status: IdeaStatus.DONE }),
      makeIdea({ status: IdeaStatus.REJECTED }),
    ];
    expect(items.filter(isApprovedForImplementation)).toHaveLength(4);
  });

  test('computes consistent successRate and clamps completion rate to 0..100', () => {
    const items = [
      makeIdea({ status: IdeaStatus.BAO_CAO_A3, implementationStatus: 'Lập báo cáo A3' }),
      makeIdea({ status: IdeaStatus.DONE, implementationStatus: 'Đã khen thưởng' }),
    ];
    expect(computeSuccessRate(items)).toBe(100);
    expect(computeCompletionOnApprovedRate(2, 2)).toBe(100);
    expect(computeCompletionOnApprovedRate(5, 2)).toBe(100);
    expect(computeCompletionOnApprovedRate(2, 0)).toBe(0);
  });

  test('filters Vietnam GMT+7 night-shift records accurately (01:30 GMT+7 = 18:30Z previous day)', () => {
    const nightShiftDec1 = makeIdea({
      ideaCode: 'NIGHT-01',
      submissionDate: new Date('2026-11-30T18:30:00.000Z'), // 2026-12-01 01:30 GMT+7
    });
    expect(toVietnamYearMonth(nightShiftDec1.submissionDate)).toBe('2026-12');
    const matched = filterIdeasByVnCriteria([nightShiftDec1], {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-01',
    });
    expect(matched).toHaveLength(1);
    expect(
      filterIdeasByVnCriteria([nightShiftDec1], {
        dateFrom: '2026-12-31',
        dateTo: '2026-12-01',
      })
    ).toHaveLength(0);
  });

  test('normalizes blank proposer name to canonical label', () => {
    expect(normalizeProposerName('')).toBe(ANONYMOUS_PROPOSER_LABEL);
    expect(normalizeProposerName('   ')).toBe(ANONYMOUS_PROPOSER_LABEL);
    expect(normalizeProposerName('Trần B')).toBe('Trần B');
  });
});

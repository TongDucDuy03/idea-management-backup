import { RewardCalculationMethod } from '../types';
import { buildIdeaSubmitPayload } from './ideaSubmitPayload';

describe('buildIdeaSubmitPayload', () => {
  it('sends null for cleared signed and Facebook dates so the server removes them', () => {
    // JSON.stringify drops undefined keys, so a cleared date must become null.
    const payload = buildIdeaSubmitPayload({ signedDate: undefined, fbPostedDate: undefined });
    const sent = JSON.parse(JSON.stringify(payload));
    expect(sent.signedDate).toBeNull();
    expect(sent.fbPostedDate).toBeNull();
  });

  it('sends chosen signed and Facebook dates as ISO strings', () => {
    const payload = buildIdeaSubmitPayload({
      signedDate: new Date('2026-12-10T00:00:00.000Z'),
      fbPostedDate: '2026-12-11T00:00:00.000Z',
    });
    expect(payload.signedDate).toBe('2026-12-10T00:00:00.000Z');
    expect(payload.fbPostedDate).toBe('2026-12-11T00:00:00.000Z');
  });
});

it('keeps Vietnamese calendar dates and sends just the edits, including cleared selects', () => {
  const before = { __v: 3, idea: 'Đề xuất\n\nGiải pháp: A\nLợi ích: B', note: 'old',
    signedDate: new Date('2026-12-16T17:00:00Z'), laborType:'Lao động trực tiếp', rewardCalculationMethod:RewardCalculationMethod.PERCENT_20 } as const;
  const edit = buildIdeaSubmitPayload({ ...before, note:'new', laborType:'', rewardCalculationMethod:undefined }, before);
  expect(JSON.parse(JSON.stringify(edit))).toEqual({__v:3, note:'new', laborType:'', rewardCalculationMethod:null});
  expect(buildIdeaSubmitPayload(before).signedDate).toBe('2026-12-17T00:00:00.000Z');
});

it('sends explicit null for cleared money fields and preserves decimal benefitValue', () => {
  const before = { __v: 2, benefitValue: 1500000.5, rewardAmount: 50000 };
  const cleared = buildIdeaSubmitPayload({ __v: 2, benefitValue: '' as any, rewardAmount: '' as any }, before);
  expect(cleared).toEqual({ __v: 2, benefitValue: null, rewardAmount: null });

  const sameZero = buildIdeaSubmitPayload({ __v: 2, benefitValue: '0' as any, rewardAmount: '0' as any }, { __v: 2, benefitValue: 0, rewardAmount: 0 });
  expect(sameZero).toEqual({ __v: 2 });

  const dec = buildIdeaSubmitPayload({ __v: 2, benefitValue: '2500000.75' as any }, before);
  expect(dec).toEqual({ __v: 2, benefitValue: 2500000.75 });
});

it('omits fbPosted when legacy record lacks fbPosted and form has false', () => {
  const patch = buildIdeaSubmitPayload({ __v: 0, fbPosted: false, note: 'same' }, { __v: 0, note: 'same' });
  expect(patch).toEqual({ __v: 0 });

  const changed = buildIdeaSubmitPayload({ __v: 0, fbPosted: true }, { __v: 0 });
  expect(changed).toEqual({ __v: 0, fbPosted: true });
});

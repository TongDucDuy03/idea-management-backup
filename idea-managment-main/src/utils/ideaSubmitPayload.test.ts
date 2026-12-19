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

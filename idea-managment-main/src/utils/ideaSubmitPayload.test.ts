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

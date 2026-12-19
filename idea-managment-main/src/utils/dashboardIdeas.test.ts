import { Idea } from '../types';
import { filterIdeasByVnCriteria } from './statisticsMetrics';
import api from '../api/config';
import { loadDashboardIdeas } from './dashboardIdeas';

jest.mock('../api/config', () => ({ __esModule: true, default: { get: jest.fn() } }));

test('public dashboard loads every page, respects rate limiting and sorts by submission date', async () => {
  const timeout = jest.spyOn(window, 'setTimeout');
  try {
    const get = api.get as jest.Mock;
    get.mockResolvedValueOnce({
      data: { ideas: [{ _id: 'b', submissionDate: '2025-01-01' }], nextCursor: 'b' },
    }).mockRejectedValueOnce({
      response: { status: 429, headers: { 'retry-after': '1' } },
    }).mockResolvedValueOnce({
      data: { ideas: [{ _id: 'a', submissionDate: '2026-12-01' }], nextCursor: null },
    });
    const rows = await loadDashboardIdeas(true);
    expect(timeout).toHaveBeenCalledWith(expect.any(Function), 1000);
    expect(rows.map(row => row._id)).toEqual(['a', 'b']);
    expect(get).toHaveBeenCalledTimes(3);
    expect(get).toHaveBeenLastCalledWith('/ideas/public', expect.objectContaining({ params: { cursor: 'b' } }));
  } finally {
    timeout.mockRestore();
  }
});

test('an incomplete download must not be displayed as a complete dashboard', async () => {
  (api.get as jest.Mock)
    .mockResolvedValueOnce({ data: { ideas: [{ _id: 'b' }], nextCursor: 'b' } })
    .mockRejectedValueOnce(new Error('offline'));
  await expect(loadDashboardIdeas(false)).rejects.toThrow('offline');
});

test.each<[string, number, string]>([
  ['week', 7, '2026-12-26'],
  ['month', 30, '2026-12-03'],
])('%s includes today and exactly the previous N-1 Vietnamese dates', (timeRange, days, start) => {
  const now = new Date('2026-12-31T17:00:00Z'); // 01/01/2027 00:00 in Vietnam
  const rows = Array.from({ length: 33 }, (_, i) => ({
    submissionDate: new Date(+now + (1 - i) * 86400000),
  } as Idea));
  const result = filterIdeasByVnCriteria(rows, { timeRange, now });
  expect(result).toHaveLength(days);
  expect(result[0].submissionDate).toEqual(now);
  expect(result[result.length - 1].submissionDate).toEqual(new Date(start + 'T00:00:00+07:00'));
});

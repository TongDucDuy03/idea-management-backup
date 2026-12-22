import React from 'react';
import '@testing-library/jest-dom';
import { render, fireEvent, screen, waitFor } from '@testing-library/react';
import api from '../api/config';
import SheetSyncDialog from './SheetSyncDialog';

jest.mock('../api/config', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

const summary = (overrides: Record<string, unknown> = {}) => ({
  source: 'sheets_api',
  dryRun: true,
  executedAt: '2026-12-11T00:00:00.000Z',
  totalRows: 10,
  matched: 9,
  updated: 3,
  unchanged: 4,
  notFoundInDb: 1,
  skippedPendingPush: 2,
  pendingPushSample: ['A-1', 'A-2'],
  warningCount: 0,
  warningsSample: [],
  changesSample: [],
  ...overrides,
});

const status = (overrides: Record<string, unknown> = {}) => ({
  webToSheetConfigured: true,
  sheetToWebSecretConfigured: true,
  csvConfigured: false,
  spreadsheetIdMasked: '1AbCde...wXyZ',
  sheetName: 'Trang tính1',
  pendingPushCount: 0,
  runtime: { lastBatchPull: summary({ dryRun: false }) },
  appsScriptCode: '// code',
  ...overrides,
});

const pullButton = () => screen.getByRole('button', { name: /Kéo cập nhật từ Sheet về Web/ });
const previewButton = () => screen.getByRole('button', { name: /Xem trước thay đổi từ Sheet/ });

beforeEach(() => {
  jest.clearAllMocks();
  (api.get as jest.Mock).mockResolvedValue({ data: status() });
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => jest.restoreAllMocks());

test('pull is disabled until the admin previews, even when an older pull result is shown', async () => {
  render(<SheetSyncDialog open onClose={() => {}} />);
  await screen.findByText(/Kết quả đồng bộ gần nhất/);
  expect(pullButton()).toBeDisabled();
});

test('pull asks for confirmation with the previewed counts and only writes when confirmed', async () => {
  (api.post as jest.Mock).mockResolvedValueOnce({ data: { message: 'Xem trước', summary: summary({ previewId: 'preview-ok' }) } });
  const onSynced = jest.fn();
  render(<SheetSyncDialog open onClose={() => {}} onSynced={onSynced} />);
  fireEvent.click(await screen.findByRole('button', { name: /Xem trước thay đổi từ Sheet/ }));
  await waitFor(() => expect(pullButton()).toBeEnabled());
  expect(api.post).toHaveBeenCalledWith('/sync/pull-from-sheet', { dryRun: true });

  // Cancel: nothing is written
  (window.confirm as jest.Mock).mockReturnValueOnce(false);
  fireEvent.click(pullButton());
  expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/ghi đè 3 ý tưởng.*2 ý tưởng/s));
  expect(api.post).toHaveBeenCalledTimes(1);

  // Confirm: the real pull runs with previewId, then a new preview is required
  (api.post as jest.Mock).mockResolvedValueOnce({ data: { message: 'Đã đồng bộ', summary: summary({ dryRun: false }) } });
  fireEvent.click(pullButton());
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/sync/pull-from-sheet', { dryRun: false, previewId: 'preview-ok' }));
  await waitFor(() => expect(onSynced).toHaveBeenCalled());
  expect(pullButton()).toBeDisabled();
});

test('pull stays disabled if preview response omits previewId', async () => {
  (api.post as jest.Mock).mockResolvedValueOnce({ data: { message: 'Xem trước', summary: summary() } });
  render(<SheetSyncDialog open onClose={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: /Xem trước thay đổi từ Sheet/ }));
  await waitFor(() => expect(previewButton()).toBeEnabled());
  expect(pullButton()).toBeDisabled();
});

test('keeps pullSummary visible while status reloads in the background after pull', async () => {
  let resolveRefresh: (val: unknown) => void = () => {};
  (api.post as jest.Mock)
    .mockResolvedValueOnce({ data: { message: 'Xem trước', summary: summary({ previewId: 'preview-bg' }) } })
    .mockResolvedValueOnce({ data: { message: 'Đã đồng bộ 7 bài', summary: summary({ dryRun: false, updated: 7 }) } });
  render(<SheetSyncDialog open onClose={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: /Xem trước thay đổi từ Sheet/ }));
  await waitFor(() => expect(pullButton()).toBeEnabled());

  (api.get as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { resolveRefresh = resolve; }));
  fireEvent.click(pullButton());
  expect(await screen.findByText(/Kết quả đồng bộ gần nhất/)).toBeInTheDocument();
  expect(screen.getByText(/Thay đổi: 7/)).toBeInTheDocument();

  resolveRefresh({ data: status() });
  expect(await screen.findByText(/Thay đổi: 7/)).toBeInTheDocument();
});

test('confirms only the requested preview and disables a stale preview on conflict', async () => {
  (api.post as jest.Mock).mockResolvedValueOnce({ data: { message: 'Xem trước', summary: summary({ previewId: 'preview-1' }) } });
  const onSynced = jest.fn();
  render(<SheetSyncDialog open onClose={() => {}} onSynced={onSynced} />);
  fireEvent.click(await screen.findByRole('button', { name: /Xem trước thay đổi từ Sheet/ }));
  await waitFor(() => expect(pullButton()).toBeEnabled());
  (api.post as jest.Mock).mockRejectedValueOnce({ response: { status: 409, data: { message: 'Dữ liệu đã đổi' } } });
  fireEvent.click(pullButton());
  await screen.findByText('Dữ liệu đã đổi');
  expect(api.post).toHaveBeenLastCalledWith('/sync/pull-from-sheet', { dryRun: false, previewId: 'preview-1' });
  expect(pullButton()).toBeDisabled();
  expect(onSynced).not.toHaveBeenCalled();
});

test('pull stays disabled when the preview finds nothing to change', async () => {
  (api.post as jest.Mock).mockResolvedValueOnce({ data: { message: 'Xem trước', summary: summary({ updated: 0 }) } });
  render(<SheetSyncDialog open onClose={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: /Xem trước thay đổi từ Sheet/ }));
  await waitFor(() => expect(previewButton()).toBeEnabled());
  expect(pullButton()).toBeDisabled();
});

test('reports concurrent changes separately from unchanged rows', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: status({
    runtime: { lastBatchPull: summary({ dryRun: false, skippedConflict: 1, conflictSample: ['RACE'] }) },
  }) });
  render(<SheetSyncDialog open onClose={() => {}} />);
  expect(await screen.findByText(/Bỏ qua 1 ý tưởng.*RACE/)).toBeInTheDocument();
});

test('warns the admin about web changes that have not reached the sheet', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: status({ pendingPushCount: 4 }) });
  render(<SheetSyncDialog open onClose={() => {}} />);
  expect(await screen.findByText(/4 ý tưởng/)).toBeInTheDocument();
});

test('warns the admin about ideas deleted on the web whose sheet rows are not deleted yet', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: status({ pendingDeleteCount: 2 }) });
  render(<SheetSyncDialog open onClose={() => {}} />);
  expect(await screen.findByText(/2 ý tưởng đã xoá trên Web/)).toBeInTheDocument();
});

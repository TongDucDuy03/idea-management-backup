import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import api from '../api/config';
import IdeaHistoryTimeline from './IdeaHistoryTimeline';

jest.mock('../api/config', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

test('renders formatted Vietnamese timeline diffs and metadata when active', async () => {
  const onTotalChange = jest.fn();
  (api.get as jest.Mock).mockResolvedValue({
    data: {
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
      items: [
        {
          _id: 'h1',
          ideaId: 'idea-1',
          ideaCode: 'ABC12345',
          action: 'update',
          source: 'admin_edit',
          actor: { username: 'admin', role: 'admin', ip: '127.0.0.1' },
          summary: 'Cập nhật 2 trường: Trạng thái, Tiền thưởng',
          changes: [
            { field: 'status', label: 'Trạng thái', oldValue: 'DE_NGHI_MOI', newValue: 'TRIEN_KHAI' },
            { field: 'rewardAmount', label: 'Tiền thưởng', oldValue: 0, newValue: 500000 },
          ],
          createdAt: '2026-11-29T09:00:00.000Z',
        },
        {
          _id: 'h2',
          ideaId: 'idea-1',
          ideaCode: 'ABC12345',
          action: 'import_update',
          source: 'excel_import',
          actor: { username: 'admin', role: 'admin' },
          summary: 'Import Excel cập nhật 1 trường: Đã thanh toán',
          changes: [
            { field: 'isPaid', label: 'Đã thanh toán', oldValue: false, newValue: true },
          ],
          metadata: { fileName: 'thang-11.xlsx', importMode: 'patch' },
          createdAt: '2026-11-28T09:00:00.000Z',
        },
      ],
    },
  });

  render(
    <IdeaHistoryTimeline
      ideaId="idea-1"
      active={true}
      onTotalChange={onTotalChange}
    />
  );

  await waitFor(() => {
    expect(screen.getByText('Cập nhật 2 trường: Trạng thái, Tiền thưởng')).toBeInTheDocument();
  });

  expect(onTotalChange).toHaveBeenCalledWith(2);
  expect(screen.getByText('Đề nghị mới')).toBeInTheDocument();
  expect(screen.getByText('Triển khai')).toBeInTheDocument();
  expect(screen.getByText('500.000 đ')).toBeInTheDocument();
  expect(screen.getByText('Chưa thanh toán')).toBeInTheDocument();
  expect(screen.getAllByText('Đã thanh toán')).toHaveLength(2);
  expect(screen.getByText('File: thang-11.xlsx (patch)')).toBeInTheDocument();
});

test('does not call API when inactive', () => {
  render(<IdeaHistoryTimeline ideaId="idea-1" active={false} />);
  expect(api.get).not.toHaveBeenCalled();
});

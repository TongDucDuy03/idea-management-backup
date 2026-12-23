import React from 'react';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import api from '../api/config';
import A3ReportForm from './A3ReportForm';
import { Idea } from '../types';

jest.mock('../api/config', () => ({ __esModule: true, default: { get: jest.fn(), put: jest.fn() } }));
const get = api.get as jest.Mock;
const put = api.put as jest.Mock;
const idea = { _id: '1', __v: 1, ideaCode: 'A3-1', department: 'QA', idea: 'Tên', solution: 'Cũ', benefit: 'Đối sách cũ' } as Idea;
const solution = () => screen.getByLabelText(/Thực trạng/);
const benefit = () => screen.getByLabelText(/Đối sách/);

async function openForm(onClose = jest.fn()) {
  get.mockResolvedValue({ data: idea });
  render(<A3ReportForm idea={idea} onClose={onClose} />);
  await waitFor(() => expect(get).toHaveBeenCalled());
  await act(async () => {});
  return onClose;
}
beforeEach(() => { get.mockReset(); put.mockReset(); });
afterEach(() => jest.useRealTimers());

test('text typed while a save is running is kept and sent by the next save', async () => {
  let respond: (value: unknown) => void = () => {};
  put.mockImplementationOnce(() => new Promise(resolve => { respond = resolve; }));
  const onClose = await openForm();
  fireEvent.change(solution(), { target: { value: 'Lần 1' } });
  jest.useFakeTimers();
  fireEvent.click(screen.getByRole('button', { name: 'Lưu báo cáo' }));
  fireEvent.change(solution(), { target: { value: 'Lần 1 và gõ thêm' } });
  await act(async () => { respond({ data: { ...idea, __v: 2, solution: 'Lần 1', benefit: 'Từ máy chủ' } }); });

  expect(solution()).toHaveValue('Lần 1 và gõ thêm');
  expect(benefit()).toHaveValue('Từ máy chủ');
  expect(screen.getByText(/chưa được lưu/)).toBeInTheDocument();
  act(() => { jest.advanceTimersByTime(5000); });
  expect(onClose).not.toHaveBeenCalled();

  put.mockResolvedValueOnce({ data: { ...idea, __v: 3 } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu báo cáo' }));
  await act(async () => {});
  expect(put.mock.calls[1][1]).toEqual({ __v: 2, solution: 'Lần 1 và gõ thêm' });
});

test('typing after a save cancels the automatic close; otherwise the form closes', async () => {
  put.mockResolvedValue({ data: { ...idea, __v: 2 } });
  const onClose = await openForm();
  jest.useFakeTimers();
  fireEvent.click(screen.getByRole('button', { name: 'Lưu báo cáo' }));
  await act(async () => {});
  fireEvent.change(solution(), { target: { value: 'Gõ sau khi lưu' } });
  act(() => { jest.advanceTimersByTime(5000); });
  expect(onClose).not.toHaveBeenCalled();
  expect(solution()).toHaveValue('Gõ sau khi lưu');

  fireEvent.click(screen.getByRole('button', { name: 'Lưu báo cáo' }));
  await act(async () => {});
  act(() => { jest.advanceTimersByTime(5000); });
  expect(onClose).toHaveBeenCalledTimes(1);
});

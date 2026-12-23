import React from 'react';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import api from '../api/config';
import A3LayoutEditor from './A3LayoutEditor';
import { Idea } from '../types';

jest.mock('../api/config', () => ({ __esModule: true, default: { get: jest.fn() } }));
const get = api.get as jest.Mock;
const idea = {
  _id: '1', ideaCode: 'ABcdef12', fullName: 'Nguyễn Thị Thử', department: 'Phòng Kinh tế kế toán',
  implementationDepartment: 'Phòng Cải tiến', idea: 'Số hóa dữ liệu', rewardAmount: 800000,
  calculationDescription: 'TỔNG TIỀN THƯỞNG CUỐI CÙNG: 375.000 VNĐ',
} as Idea;
const SEAL_URL = '/company-seal';
const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
/** Số quyết định và con dấu là hai yêu cầu riêng. */
const mockApi = (decision: () => Promise<unknown>, seal: () => Promise<unknown> = async () => ({ data: png })) =>
  get.mockImplementation((url: string) => (url === SEAL_URL ? seal() : decision()));
const sealImage = () => screen.getByRole('img', { name: 'Xem trước quyết định khen thưởng' }).querySelector('image');
beforeEach(() => get.mockReset());

test('company seal is stamped by default and can be turned off', async () => {
  mockApi(async () => ({ data: { decisionNumber: 'CT26.304' } }));
  render(<A3LayoutEditor open idea={idea} onClose={() => {}} />);
  await waitFor(() => expect(sealImage()?.getAttribute('href')).toMatch(/^data:image\/png;base64,/));
  expect(screen.getByLabelText('Đóng dấu công ty')).toBeChecked();
  fireEvent.click(screen.getByLabelText('Đóng dấu công ty'));
  expect(sealImage()).toBeNull();
});

test('a seal that cannot be loaded is reported, not silently left out', async () => {
  mockApi(async () => ({ data: { decisionNumber: 'CT26.304' } }), async () => { throw new Error('404'); });
  render(<A3LayoutEditor open idea={idea} onClose={() => {}} />);
  expect(await screen.findByText(/Không tải được con dấu/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xuất PDF' })).toBeDisabled());
  fireEvent.click(screen.getByLabelText('Đóng dấu công ty'));
  expect(screen.getByRole('button', { name: 'Xuất PDF' })).toBeEnabled();
});

test('fills the number from the Sheet, warns about a different amount and can be turned off', async () => {
  mockApi(async () => ({ data: { decisionNumber: 'CT26.304' } }));
  render(<A3LayoutEditor open idea={idea} onClose={() => {}} />);
  await waitFor(() => expect(screen.getByLabelText('Số quyết định')).toHaveValue('CT26.304'));
  expect(get.mock.calls[0][0]).toBe('/sync/decision-number/ABcdef12');
  expect(screen.getByLabelText('Tên cải tiến')).toHaveValue('Số hóa dữ liệu');
  expect(screen.getByText(/khác ô Tiền thưởng/)).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Xem trước quyết định khen thưởng' })).toHaveTextContent('Tám trăm nghìn đồng');
  fireEvent.click(screen.getByLabelText('Kèm quyết định khen thưởng'));
  expect(screen.queryByRole('img', { name: 'Xem trước quyết định khen thưởng' })).toBeNull();
});

test('lookup failure keeps export available with manual entry', async () => {
  mockApi(() => Promise.reject({ response: { data: { message: 'Sheet lỗi' } } }));
  render(<A3LayoutEditor open idea={idea} onClose={() => {}} />);
  expect(await screen.findByText('Sheet lỗi')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Số quyết định'), { target: { value: 'CT26.999' } });
  expect(screen.getByLabelText('Số quyết định')).toHaveValue('CT26.999');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xuất PDF' })).toBeEnabled());
});

test('no reward amount means no decision page and no Sheet lookup', () => {
  render(<A3LayoutEditor open idea={{ ...idea, rewardAmount: 0 }} onClose={() => {}} />);
  expect(screen.getByLabelText('Kèm quyết định khen thưởng')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Xuất PDF' })).toBeEnabled();
  expect(get).not.toHaveBeenCalled();
});

test('a late answer for the previous idea never fills the next one', async () => {
  const pending: Array<(value: unknown) => void> = [];
  mockApi(() => new Promise(resolve => pending.push(resolve)));
  const { rerender } = render(<A3LayoutEditor open idea={idea} onClose={() => {}} />);
  rerender(<A3LayoutEditor open idea={{ ...idea, _id: '2', ideaCode: 'OTHER' }} onClose={() => {}} />);
  await act(async () => { pending[1]({ data: { decisionNumber: 'CT26.305' } }); });
  await act(async () => { pending[0]({ data: { decisionNumber: 'CT26.304' } }); });
  expect(screen.getByLabelText('Số quyết định')).toHaveValue('CT26.305');
});

import React from 'react';
import '@testing-library/jest-dom';
import { render, fireEvent, screen, waitFor } from '@testing-library/react';
import IdeaDialog from './IdeaDialog';
import { Idea, IdeaStatus, RewardCalculationMethod } from '../types';

const baseIdea: Idea = {
  _id: 'idea-1',
  __v: 3,
  ideaCode: 'VICO-001',
  fullName: 'Nguyễn Văn A',
  department: 'PX Hoàn thiện',
  idea: 'Cải tiến thao tác',
  solution: 'Hiện trạng',
  benefit: 'Giải pháp',
  status: IdeaStatus.TRIEN_KHAI,
  submissionDate: new Date('2026-12-01T02:00:00.000Z'),
  note: 'Ghi chú cũ',
  benefitValue: 1500000,
  rewardAmount: 50000,
  rewardCalculationMethod: RewardCalculationMethod.PERCENT_20,
  rewardApprovalDate: new Date('2026-12-11T07:30:00.000Z'),
};

const openRewardTab = () => fireEvent.click(screen.getByRole('tab', { name: 'Khen thưởng' }));
const openImageTab = () => fireEvent.click(screen.getByRole('tab', { name: 'Hình ảnh' }));

describe('IdeaDialog — money, enum, timezone, image error and 409 recovery', () => {
  afterEach(() => jest.restoreAllMocks());

  test('displays rewardApprovalDate in Vietnam timezone and accepts clearing money/enum and decimal benefitValue', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    render(<IdeaDialog open isEdit idea={baseIdea} onSave={onSave} onClose={onClose} />);

    openRewardTab();
    const approvalInput = screen.getByLabelText('Ngày duyệt khen thưởng') as HTMLInputElement;
    expect(approvalInput.value).toBe('2026-12-11T14:30');

    const benefitInput = screen.getByLabelText('Giá trị làm lợi (VND)');
    const rewardInput = screen.getByLabelText('Tiền thưởng (VND)');

    // Reject fractional rewardAmount inline
    fireEvent.change(rewardInput, { target: { value: '50000.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Tiền thưởng phải là số nguyên không âm/);
    expect(onSave).not.toHaveBeenCalled();

    // Clear both money fields -> explicit null; also test decimal benefitValue first
    fireEvent.change(benefitInput, { target: { value: '2500000.5' } });
    fireEvent.change(rewardInput, { target: { value: '' } });
    fireEvent.mouseDown(screen.getByLabelText('Phương thức tính thưởng'));
    fireEvent.click(screen.getByRole('option', { name: /Chưa áp dụng/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({
      __v: 3,
      benefitValue: 2500000.5,
      rewardAmount: null,
      rewardCalculationMethod: null,
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  test('409 rebase preserves draft text and newly uploaded base64 image without auto-submitting', async () => {
    const latestFromServer: Idea = {
      ...baseIdea,
      __v: 4,
      status: IdeaStatus.KHEN_THUONG,
      rewardAmount: 200000,
      note: 'Ghi chú từ người khác',
    };
    const onSave = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 409, data: { message: 'Conflict', latest: latestFromServer } } })
      .mockResolvedValueOnce(undefined);
    const onClose = jest.fn();

    render(<IdeaDialog open isEdit idea={baseIdea} onSave={onSave} onClose={onClose} />);

    // Mock Image onload and jsdom URL object URL helpers for base64 upload
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const createSpy = jest.fn().mockReturnValue('blob:mock-ok');
    const revokeSpy = jest.fn();
    URL.createObjectURL = createSpy;
    URL.revokeObjectURL = revokeSpy;
    const origCreateElement = document.createElement.bind(document);
    jest.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreateElement(tag);
      if (tag === 'canvas') {
        (el as any).getContext = () => ({ drawImage: jest.fn() });
        (el as any).toDataURL = () => 'data:image/jpeg;base64,ZmFrZQ==';
      }
      return el;
    });
    const OrigImage = window.Image;
    class MockOkImage {
      width = 100;
      height = 80;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    (window as any).Image = MockOkImage;

    try {
      openImageTab();
      const fileInput = screen.getByLabelText(/Tải lên Hình ảnh Trước/) as HTMLInputElement;
      fireEvent.change(fileInput, { target: { files: [new File(['img'], 'ok.png', { type: 'image/png' })] } });
      await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith('blob:mock-ok'));
      expect(createSpy).toHaveBeenCalled();

      fireEvent.click(screen.getByRole('tab', { name: 'Thông tin cơ bản' }));
      fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: 'Bản nháp của tôi' } });

      fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
      expect(await screen.findByText(/Xung đột phiên bản.*v4/)).toBeInTheDocument();
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();

      // Rebase keeps draft & image, adopts latest status/rewardAmount/__v, and does NOT auto-submit
      fireEvent.click(screen.getByRole('button', { name: /Nạp bản mới & giữ nội dung tôi sửa/ }));
      expect(onSave).toHaveBeenCalledTimes(1);
      expect((screen.getByLabelText('Ghi chú') as HTMLInputElement).value).toBe('Bản nháp của tôi');

      // User reviews and clicks Save again with v4
      fireEvent.click(screen.getByRole('button', { name: /Lưu với phiên bản v4/ }));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
      expect(onSave).toHaveBeenLastCalledWith({
        __v: 4,
        note: 'Bản nháp của tôi',
        beforeImage: 'data:image/jpeg;base64,ZmFrZQ==',
      });
    } finally {
      (window as any).Image = OrigImage;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  test('409 reload discards draft after 2-step confirmation; deleted record locks save', async () => {
    const latest: Idea = { ...baseIdea, __v: 5, note: 'Bản server mới' };
    const onSave = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 409, data: { latest } } })
      .mockRejectedValueOnce({ response: { status: 409, data: { latest: null, deleted: true } } });

    render(<IdeaDialog open isEdit idea={baseIdea} onSave={onSave} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: 'Sẽ bỏ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));

    await screen.findByText(/Xung đột phiên bản.*v5/);
    fireEvent.click(screen.getByRole('button', { name: /Nạp bản mới \(bỏ sửa của tôi\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận bỏ nội dung tôi sửa/ }));
    expect((screen.getByLabelText('Ghi chú') as HTMLInputElement).value).toBe('Bản server mới');

    // Second save sees deleted record -> locks save button, keeps draft readable
    fireEvent.click(screen.getByRole('button', { name: /Lưu với phiên bản v5/ }));
    expect(await screen.findByText(/Bản ghi đã bị xóa bởi người dùng khác/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Không thể lưu \(đã bị xóa\)/ })).toBeDisabled();
    expect((screen.getByLabelText('Ghi chú') as HTMLInputElement).value).toBe('Bản server mới');
  });

  test('optimizeImage rejects corrupt images cleanly and revokes object URL', async () => {
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn().mockReturnValue('blob:mock-bad');
    const revokeSpy = jest.fn();
    URL.revokeObjectURL = revokeSpy;
    const OrigImage = window.Image;
    class MockBadImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        setTimeout(() => this.onerror?.(), 0);
      }
    }
    (window as any).Image = MockBadImage;

    try {
      render(<IdeaDialog open isEdit idea={baseIdea} onSave={jest.fn()} onClose={() => {}} />);
      openImageTab();
      const fileInput = screen.getByLabelText(/Tải lên Hình ảnh Trước/) as HTMLInputElement;
      fireEvent.change(fileInput, { target: { files: [new File(['bad'], 'broken.png', { type: 'image/png' })] } });

      expect(await screen.findByText(/Tệp ảnh bị hỏng/)).toBeInTheDocument();
      expect(revokeSpy).toHaveBeenCalledWith('blob:mock-bad');
      expect(screen.getByRole('button', { name: 'Cập nhật' })).toBeEnabled();
    } finally {
      (window as any).Image = OrigImage;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  test('409 conflict diff table shows server-side beforeImageUrl changes and flags overlap', async () => {
    const ideaWithImg = {
      ...baseIdea,
      beforeImageUrl: 'https://example.com/uploads/old.jpg',
    } as unknown as Idea;
    const latestWithNewImg = {
      ...baseIdea,
      __v: 4,
      beforeImageUrl: 'https://example.com/uploads/server-new.jpg',
    } as unknown as Idea;
    const onSave = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 409, data: { latest: latestWithNewImg } } });

    render(<IdeaDialog open isEdit idea={ideaWithImg} onSave={onSave} onClose={() => {}} />);
    openImageTab();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa hình ảnh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));

    expect(await screen.findByText(/Xung đột phiên bản.*v4/)).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: /Hình ảnh trước cải tiến/ })).toBeInTheDocument();
    expect(screen.getByText('Trùng')).toBeInTheDocument();
    expect(screen.getByText('Đã xóa ảnh')).toBeInTheDocument();
  });

  test('cannot be closed while a save is pending, so the result never reaches another idea', async () => {
    let fail: (reason: unknown) => void = () => {};
    const onSave = jest.fn(() => new Promise<void>((_, reject) => { fail = reject; }));
    const onClose = jest.fn();
    render(<IdeaDialog open isEdit idea={baseIdea} onSave={onSave} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());

    expect(screen.getByRole('button', { name: 'Đóng hộp thoại' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    fail({ response: { status: 500, data: { message: 'Lỗi máy chủ' } } });
    expect(await screen.findByText('Lỗi máy chủ')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('an old invalid amount does not block editing other fields, but a newly typed one does', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const legacy = { ...baseIdea, rewardAmount: 1000.5 };
    render(<IdeaDialog open isEdit idea={legacy} onSave={onSave} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Họ và tên/), { target: { value: 'Nguyễn Văn B' } });
    openRewardTab();
    fireEvent.change(screen.getByLabelText('Tiền thưởng (VND)'), { target: { value: '2000.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Tiền thưởng phải là số nguyên không âm/);
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Tiền thưởng (VND)'), { target: { value: '1000.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ __v: 3, fullName: 'Nguyễn Văn B' }));
  });
});

import {
  parseCleanIdeaPreview,
  normalizeScreamingCaps,
  formatCleanIdeaDetailText,
  toVietnamDateStr,
} from './ideaTextParser';

describe('ideaTextParser - parseCleanIdeaPreview, formatCleanIdeaDetailText & helpers', () => {
  test('1. cleans messy VICO Kaizen form dump with headers, separators, emojis, and repeated metadata', () => {
    const rawIdea = [
      'BẢN ĐỀ XUẤT CẢI TIẾN (KAIZEN)',
      '---',
      'Mã ý tưởng: KZ-2026-0089',
      'Người đề xuất: Nguyễn Văn Minh',
      'Đơn vị: Phân xưởng Cơ điện',
      'PX Cơ điện',
      '💡 TÊN CẢI TIẾN: CẢI TIẾN HỆ THỐNG THU HỒI NHIỆT KHÍ THẢI LÒ HƠI SỐ 3 TẠI PX CƠ ĐIỆN',
      '===',
      '⚠️ Hiện trạng và vấn đề: Khí thải đầu ra lò hơi đang ở mức nhiệt cao gây thất thoát năng lượng.',
      '🔧 Giải pháp: Lắp đặt bộ trao đổi nhiệt inox 304 tận dụng gia nhiệt nước cấp.',
    ].join('\n');

    const result = parseCleanIdeaPreview(rawIdea, 'Phân xưởng Cơ điện');

    expect(result.title).toBe('Cải tiến hệ thống thu hồi nhiệt khí thải lò hơi số 3 tại PX cơ điện');
    expect(result.excerpt).toContain('Khí thải đầu ra lò hơi đang ở mức nhiệt cao');
    expect(result.excerpt).toContain('Lắp đặt bộ trao đổi nhiệt inox 304');
    expect(result.title).not.toContain('BẢN ĐỀ XUẤT');
    expect(result.excerpt).not.toContain('Nguyễn Văn Minh');
  });

  test('2. preserves short single-line E2E and factory codes like E2E-A3, E2E-NEW, CS05-0003 intact', () => {
    expect(parseCleanIdeaPreview('E2E-A3')).toEqual({
      title: 'E2E-A3',
      excerpt: '',
    });
    expect(parseCleanIdeaPreview('E2E-NEW', 'Phòng Kỹ thuật')).toEqual({
      title: 'E2E-NEW',
      excerpt: '',
    });
    expect(parseCleanIdeaPreview('CS05-0003')).toEqual({
      title: 'CS05-0003',
      excerpt: '',
    });
  });

  test('3. normalizes screaming uppercase Vietnamese while preserving codes, acronyms, and temperature units (34 độ C)', () => {
    const screaming =
      'CẢI TIẾN GÁ KẸP TRÊN MÁY CNC VÀ DÂY CHUYỀN DISA CS05-0003 (D800) ĐẠT CHUẨN 5S, HẠ NHIỆT ĐỘ XUỐNG 34 ĐỘ C, GIẢM 12% NG TẠI VICO';
    const normalized = normalizeScreamingCaps(screaming);

    expect(normalized).toBe(
      'Cải tiến gá kẹp trên máy CNC và dây chuyền DISA CS05-0003 (D800) đạt chuẩn 5S, hạ nhiệt độ xuống 34 độ C, giảm 12% NG tại VICO'
    );

    // Ensure words like "tốc độ cao" are NOT altered to "tốc độ Cao"
    expect(normalizeScreamingCaps('duy trì tốc độ cao ở mức 34 độ c.')).toBe(
      'duy trì tốc độ cao ở mức 34 độ C.'
    );
  });

  test('4. does not alter normal mixed-case sentences even when containing acronyms', () => {
    const normalLine = 'Ứng dụng PLC và màn hình HMI kiểm soát nhiệt độ tại Phòng QA/QC';
    expect(normalizeScreamingCaps(normalLine)).toBe(normalLine);
    expect(parseCleanIdeaPreview(normalLine)).toEqual({
      title: normalLine,
      excerpt: '',
    });
  });

  test('5. keeps single long line intact as title (never artificially splitting middle words) and uses fallbackSolution as excerpt', () => {
    const singleLongLine =
      'Lắp đặt thêm biến tần điều khiển tốc độ động cơ quạt hút bụi trung tâm tại khu vực gia công cơ khí nhằm tiết kiệm điện năng tiêu thụ hàng tháng cho nhà máy';

    const withoutFallback = parseCleanIdeaPreview(singleLongLine);
    expect(withoutFallback.title).toBe(singleLongLine);
    expect(withoutFallback.excerpt).toBe('');

    const withFallback = parseCleanIdeaPreview(
      singleLongLine,
      'PX Cơ điện',
      'Quạt hút đang chạy trực tiếp 100% công suất suốt ca làm việc.'
    );
    expect(withFallback.title).toBe(singleLongLine);
    expect(withFallback.excerpt).toBe(
      'Quạt hút đang chạy trực tiếp 100% công suất suốt ca làm việc.'
    );
  });

  test('6. uses cleaned fallbackSolution as excerpt when rawIdea only has a single title line', () => {
    const result = parseCleanIdeaPreview(
      '📌 Đề xuất: Chế tạo xe đẩy chuyên dụng vận chuyển khuôn mẫu',
      'PX Cơ khí',
      'HIỆN TRẠNG VÀ VẤN ĐỀ\n• Công nhân phải khiêng tay mất nhiều sức và tiềm ẩn rủi ro an toàn.'
    );

    expect(result.title).toBe('Chế tạo xe đẩy chuyên dụng vận chuyển khuôn mẫu');
    expect(result.excerpt).toBe('Công nhân phải khiêng tay mất nhiều sức và tiềm ẩn rủi ro an toàn.');
  });

  test('7. strips standalone form headers case-insensitively and handles empty/whitespace inputs gracefully', () => {
    expect(parseCleanIdeaPreview('')).toEqual({ title: 'Không có nội dung', excerpt: '' });
    expect(parseCleanIdeaPreview('   \n --- \n *** \n === ')).toEqual({
      title: 'Không có nội dung',
      excerpt: '',
    });
    expect(
      parseCleanIdeaPreview(
        'PHIẾU ĐỀ XUẤT Ý TƯỞNG\nTÊN ĐỀ TÀI\nNỘI DUNG Ý TƯỞNG\nPX Cơ điện',
        'PX Cơ điện'
      )
    ).toEqual({
      title: 'Không có nội dung',
      excerpt: '',
    });
  });

  test('8. formatCleanIdeaDetailText removes junk form headers while preserving paragraphs and normal strings 100%', () => {
    expect(formatCleanIdeaDetailText('Cải tiến dây chuyền kiểm thử')).toBe(
      'Cải tiến dây chuyền kiểm thử'
    );

    const messyDetail = [
      'BẢN ĐỀ XUẤT CẢI TIẾN',
      'TÊN CẢI TIẾN',
      'PX Cơ điện',
      'Mã ý tưởng: KZ-01',
      '💡 Tên ý tưởng: HẠ NHIỆT ĐỘ BUỒNG SẤY XUỐNG 34 ĐỘ C TẠI PX CƠ ĐIỆN',
      '',
      'NỘI DUNG CẢI TIẾN',
      '- Bọc bảo ôn đường ống dẫn hơi nóng.',
      '- Lắp cảm biến nhiệt tự động đóng ngắt van.',
    ].join('\n');

    expect(formatCleanIdeaDetailText(messyDetail, 'Phân xưởng Cơ điện')).toBe(
      [
        'Hạ nhiệt độ buồng sấy xuống 34 độ C tại PX cơ điện',
        '',
        '- Bọc bảo ôn đường ống dẫn hơi nóng.',
        '- Lắp cảm biến nhiệt tự động đóng ngắt van.',
      ].join('\n')
    );
  });

  test('9. leaves rawIdea input completely unmutated (non-destructive guarantee)', () => {
    const raw = 'BẢN ĐỀ XUẤT CẢI TIẾN\n💡 Đề xuất: LẮP BIẾN TẦN CHO QUẠT HÚT D800';
    const snapshot = `${raw}`;
    const parsed = parseCleanIdeaPreview(raw, 'PX Cơ điện');
    expect(raw).toBe(snapshot);
    expect(parsed.title).toBe('Lắp biến tần cho quạt hút D800');
  });

  test('10. converts UTC timestamps accurately to Asia/Ho_Chi_Minh YYYY-MM-DD without GMT+14 bug', () => {
    expect(toVietnamDateStr('2026-10-11T18:30:00.000Z')).toBe('2026-10-12');
    expect(toVietnamDateStr('2026-10-11T16:30:00.000Z')).toBe('2026-10-11');
    expect(toVietnamDateStr('')).toBe('');
    expect(toVietnamDateStr('invalid-date')).toBe('');
  });
});

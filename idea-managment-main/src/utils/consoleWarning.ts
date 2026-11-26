/**
 * Displays a Self-XSS warning in the browser DevTools console in production
 * builds to discourage social-engineering scripts and unauthorized tampering.
 */
export function showSelfXssWarning(): void {
  if (process.env.NODE_ENV !== 'production' || typeof window === 'undefined') {
    return;
  }

  try {
    console.log(
      '%cDỪNG LẠI!',
      'color: #dc2626; font-size: 36px; font-weight: 800; text-shadow: 1px 1px 0 #7f1d1d;'
    );
    console.log(
      '%cĐây là khu vực dành cho bộ phận kỹ thuật VICO. Việc sao chép hoặc dán mã lạ vào đây có thể làm lộ tài khoản và dữ liệu nội bộ (tấn công Self-XSS).',
      'font-size: 14px; font-weight: 600; color: #1e293b;'
    );
  } catch {
    // Ignore environments where console formatting is unavailable
  }
}

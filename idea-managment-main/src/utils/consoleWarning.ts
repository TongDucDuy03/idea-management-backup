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
      '%c🤨 Vào đây làm gì? Đi ra đi! 👋😜',
      [
        "font-family: 'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', cursive",
        'font-size: 34px',
        'font-weight: 900',
        'color: #fde047',
        'background: linear-gradient(90deg, #ec4899, #8b5cf6, #3b82f6)',
        'padding: 10px 20px',
        'border-radius: 16px',
        'text-shadow: 3px 3px 0 #be185d, -1px -1px 0 #1e1b4b',
        'letter-spacing: 1px',
      ].join('; ')
    );
    console.log(
      '%cĐây là khu vực dành cho bộ phận kỹ thuật VICO. Việc sao chép hoặc dán mã lạ vào đây có thể làm lộ tài khoản và dữ liệu nội bộ (tấn công Self-XSS).',
      'font-size: 14px; font-weight: 600; color: #1e293b;'
    );
  } catch {
    // Ignore environments where console formatting is unavailable
  }
}

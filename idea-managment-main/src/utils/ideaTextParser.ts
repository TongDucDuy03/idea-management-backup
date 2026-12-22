/**
 * Non-destructive text cleaner & preview/detail formatter for VICO Kaizen ideas.
 * Used strictly for table summaries (`ideaSummary`), mobile cards, and read-only Drawer view —
 * NEVER mutates raw data in state, API payloads, or IdeaDialog editor inputs.
 */

const FORM_HEADER_LINES = new Set<string>([
  'bản đề xuất cải tiến',
  'bản đề xuất cải tiến (kaizen)',
  'phiếu đề xuất cải tiến',
  'phiếu đề xuất ý tưởng',
  'tên cải tiến',
  'tên ý tưởng',
  'tên đề tài',
  'nội dung cải tiến',
  'nội dung ý tưởng',
  'đơn vị người đề xuất',
  'đối tượng và phạm vi',
  'hiện trạng và vấn đề',
  'thực trạng',
  'giải pháp',
  'lợi ích',
]);

const PRESERVED_ACRONYMS = new Set<string>([
  'VICO',
  'PX',
  'QA',
  'QC',
  'KCS',
  'CNC',
  'PLC',
  'HMI',
  'CMM',
  'TGS',
  'ISO',
  'TPM',
  'OEE',
  'KPI',
  'LED',
  'UV',
  'VND',
  'IT',
  'HR',
  'LAB',
  'DISA',
  'GCCK',
  'OK',
  'NG',
]);

// Matches separator-only lines like ---, ===, ***
const SEPARATOR_LINE_RE = /^[-=*_~]{3,}$/;

// Leading decorative emojis/bullets (💡 ⚠️ 🔧 ✅ 📌 🎯 🔥 👉 🚀 ▪ • ● ✓ ✔ * -)
const LEADING_DECORATION_RE =
  /^(?:\uD83D\uDCA1|\u26A0\uFE0F?|\uD83D\uDD27|\u2705|\uD83D\uDCCC|\uD83C\uDFAF|\uD83D\uDD25|\uD83D\uDC49|\uD83D\uDE80|\u25AA\uFE0F?|\u2022|\u25CF|\u2713|\u2714|\*|-(?!\d)|\u2013|\u2014|\uFE0F|\s)+/;

// Leading decorative emojis only (preserves normal text bullets in multi-line detail view)
const LEADING_EMOJI_ONLY_RE =
  /^(?:\uD83D\uDCA1|\u26A0\uFE0F?|\uD83D\uDD27|\u2705|\uD83D\uDCCC|\uD83C\uDFAF|\uD83D\uDD25|\uD83D\uDC49|\uD83D\uDE80|\uFE0F|\s)+/;

// Metadata lines repeating adjacent columns
const METADATA_PREFIX_RE =
  /^(?:mã ý tưởng|mã số|người đề xuất|họ và tên|đơn vị|phòng ban)\s*:/i;

// Inline field labels at the start of a content line (for preview)
const INLINE_LABEL_PREFIX_RE =
  /^(?:tên ý tưởng|tên cải tiến|tên đề tài|đề xuất|nội dung cải tiến|nội dung ý tưởng|hiện trạng và vấn đề|hiện trạng|thực trạng)\s*:\s*/i;

// Inline redundant title labels at the start of a line (for Drawer detail view)
const INLINE_DETAIL_TITLE_PREFIX_RE =
  /^(?:tên ý tưởng|tên cải tiến|tên đề tài|nội dung cải tiến|nội dung ý tưởng)\s*:\s*/i;

// Temperature unit post-processor: e.g. "34 độ c" -> "34 độ C" (Unicode-safe boundary, avoids "tốc độ cao")
const TEMPERATURE_UNIT_RE =
  /(^|[\s([{0-9°~><=+-])(độ)\s+([cfk])(?=$|[\s)\]}.,;:!?/%-])/gi;

const fixTemperatureUnits = (text: string): string =>
  text.replace(
    TEMPERATURE_UNIT_RE,
    (_match, prefix: string, degWord: string, unit: string) =>
      `${prefix}${degWord} ${unit.toUpperCase()}`
  );

const isLetter = (ch: string): boolean =>
  ch.toLocaleLowerCase('vi-VN') !== ch.toLocaleUpperCase('vi-VN');

const normalizeDepartmentKey = (dept: string): string =>
  dept
    .toLocaleLowerCase('vi-VN')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:phân xưởng|px\.?)\s+/i, 'px ')
    .replace(/^(?:phòng|p\.?)\s+/i, 'p ');

/**
 * Normalizes ALL-CAPS Vietnamese lines (length >= 12 and > 75% uppercase letters)
 * into readable sentence case while preserving factory acronyms, alphanumeric codes,
 * and temperature units ("34 độ C").
 */
export function normalizeScreamingCaps(line: string): string {
  if (!line || line.length < 12) {
    return fixTemperatureUnits(line);
  }

  let totalLetters = 0;
  let upperLetters = 0;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charAt(i);
    if (isLetter(ch)) {
      totalLetters += 1;
      if (ch === ch.toLocaleUpperCase('vi-VN')) {
        upperLetters += 1;
      }
    }
  }

  if (totalLetters === 0 || upperLetters / totalLetters <= 0.75) {
    return fixTemperatureUnits(line);
  }

  const tokens = line.split(/(\s+)/);
  const transformed = tokens
    .map((token) => {
      if (!token || /^\s+$/.test(token)) {
        return token;
      }

      const leadMatch = token.match(/^[([{"'«“]+/);
      const leading = leadMatch ? leadMatch[0] : '';
      const restAfterLead = token.slice(leading.length);

      const trailMatch = restAfterLead.match(/[)\]}"'»”.,:;!?]+$/);
      const trailing = trailMatch ? trailMatch[0] : '';
      const core = trailing
        ? restAfterLead.slice(0, restAfterLead.length - trailing.length)
        : restAfterLead;

      if (!core) {
        return token;
      }

      // Preserve any token containing digits, hyphens, or slashes (e.g., CS05-0003, D800, E2E-A3, 5S, A3, 12%)
      if (/[0-9\-/]/.test(core)) {
        return `${leading}${core}${trailing}`;
      }

      // Preserve technical & factory acronyms
      const upperCore = core.toUpperCase();
      if (PRESERVED_ACRONYMS.has(upperCore)) {
        return `${leading}${upperCore}${trailing}`;
      }

      return `${leading}${core.toLocaleLowerCase('vi-VN')}${trailing}`;
    })
    .join('');

  // Capitalize the very first letter of the sentence
  let result = transformed;
  for (let i = 0; i < transformed.length; i += 1) {
    const ch = transformed.charAt(i);
    if (isLetter(ch)) {
      result =
        transformed.slice(0, i) +
        ch.toLocaleUpperCase('vi-VN') +
        transformed.slice(i + 1);
      break;
    }
  }

  return fixTemperatureUnits(result);
}

function cleanLines(rawText: string, department?: string): string[] {
  const deptKey = department ? normalizeDepartmentKey(department) : '';
  const deptLower = department
    ? department.toLocaleLowerCase('vi-VN').replace(/\s+/g, ' ').trim()
    : '';

  const rawLines = rawText.split(/\r?\n/);
  const result: string[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    let line = rawLines[i].replace(/\s+/g, ' ').trim();
    if (!line || SEPARATOR_LINE_RE.test(line)) {
      continue;
    }

    // Strip leading emojis and decorative bullets
    line = line.replace(LEADING_DECORATION_RE, '').trim();
    if (!line || SEPARATOR_LINE_RE.test(line)) {
      continue;
    }

    // Check standalone form headers (allow optional trailing colon)
    const headerCandidate = line
      .replace(/[:：]+$/, '')
      .trim()
      .toLocaleLowerCase('vi-VN');
    if (FORM_HEADER_LINES.has(headerCandidate)) {
      continue;
    }

    // Skip metadata lines repeating adjacent columns
    if (METADATA_PREFIX_RE.test(line)) {
      continue;
    }

    // Skip lines that only repeat the record's own department name
    if (deptKey.length >= 2) {
      const lineLower = line.toLocaleLowerCase('vi-VN');
      if (lineLower === deptLower || normalizeDepartmentKey(line) === deptKey) {
        continue;
      }
    }

    // Strip inline label prefix on the same line (e.g., "Tên cải tiến: ...")
    line = line.replace(INLINE_LABEL_PREFIX_RE, '').replace(LEADING_DECORATION_RE, '').trim();
    if (!line || SEPARATOR_LINE_RE.test(line)) {
      continue;
    }

    // Check again in case stripping inline prefix left only a form header
    const afterPrefixHeader = line.replace(/[:：]+$/, '').trim().toLocaleLowerCase('vi-VN');
    if (FORM_HEADER_LINES.has(afterPrefixHeader)) {
      continue;
    }

    result.push(normalizeScreamingCaps(line));
  }

  return result;
}

/**
 * Produces `{ title, excerpt }` for compact table rows and mobile cards.
 * Never artificially splits a single-line sentence so CSS line-clamping never drops middle words.
 */
export function parseCleanIdeaPreview(
  rawIdea?: string,
  department?: string,
  fallbackSolution?: string
): { title: string; excerpt: string } {
  const ideaLines = rawIdea ? cleanLines(rawIdea, department) : [];
  const fallbackLines = fallbackSolution ? cleanLines(fallbackSolution, department) : [];

  if (ideaLines.length === 0) {
    if (fallbackLines.length > 0) {
      return {
        title: fallbackLines[0],
        excerpt: fallbackLines.slice(1).join(' · '),
      };
    }
    return { title: 'Không có nội dung', excerpt: '' };
  }

  const title = ideaLines[0];

  if (ideaLines.length === 1) {
    const fallbackExcerpt = fallbackLines.filter((line) => line !== title).join(' · ');
    return {
      title,
      excerpt: fallbackExcerpt,
    };
  }

  const restExcerpt = ideaLines.slice(1).join(' · ');
  return {
    title,
    excerpt: restExcerpt || fallbackLines.filter((line) => line !== title).join(' · '),
  };
}

/**
 * Formats the full idea body for the read-only Detail Drawer ("Hồ sơ ý tưởng"):
 * Strips redundant standalone form headers, repeated department/code metadata, and inline
 * "💡 Tên ý tưởng:" prefixes, normalizes ALL-CAPS lines, and preserves real paragraphs & newlines.
 */
export function formatCleanIdeaDetailText(rawIdea?: string, department?: string): string {
  if (!rawIdea || !rawIdea.trim()) {
    return 'Không có';
  }

  const deptKey = department ? normalizeDepartmentKey(department) : '';
  const deptLower = department
    ? department.toLocaleLowerCase('vi-VN').replace(/\s+/g, ' ').trim()
    : '';

  const rawLines = rawIdea.split(/\r?\n/);
  const outputLines: string[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const trimmed = rawLines[i].replace(/[ \t]+/g, ' ').trim();

    if (!trimmed) {
      // Preserve paragraph break (max 1 consecutive empty line, never at start)
      if (outputLines.length > 0 && outputLines[outputLines.length - 1] !== '') {
        outputLines.push('');
      }
      continue;
    }

    if (SEPARATOR_LINE_RE.test(trimmed)) {
      continue;
    }

    const strippedForCheck = trimmed.replace(LEADING_DECORATION_RE, '').trim();
    if (!strippedForCheck || SEPARATOR_LINE_RE.test(strippedForCheck)) {
      continue;
    }

    const headerCandidate = strippedForCheck
      .replace(/[:：]+$/, '')
      .trim()
      .toLocaleLowerCase('vi-VN');
    if (FORM_HEADER_LINES.has(headerCandidate)) {
      continue;
    }

    if (METADATA_PREFIX_RE.test(strippedForCheck)) {
      continue;
    }

    if (deptKey.length >= 2) {
      const checkLower = strippedForCheck.toLocaleLowerCase('vi-VN');
      if (checkLower === deptLower || normalizeDepartmentKey(strippedForCheck) === deptKey) {
        continue;
      }
    }

    // Strip leading emojis and redundant inline title prefix ("💡 Tên ý tưởng: ...")
    let cleanedLine = trimmed
      .replace(LEADING_EMOJI_ONLY_RE, '')
      .replace(INLINE_DETAIL_TITLE_PREFIX_RE, '')
      .replace(LEADING_EMOJI_ONLY_RE, '')
      .trim();

    if (!cleanedLine) {
      continue;
    }

    const afterPrefixHeader = cleanedLine
      .replace(/[:：]+$/, '')
      .trim()
      .toLocaleLowerCase('vi-VN');
    if (FORM_HEADER_LINES.has(afterPrefixHeader)) {
      continue;
    }

    outputLines.push(normalizeScreamingCaps(cleanedLine));
  }

  // Remove trailing blank line if any
  while (outputLines.length > 0 && outputLines[outputLines.length - 1] === '') {
    outputLines.pop();
  }

  if (outputLines.length === 0) {
    return 'Không có';
  }

  return outputLines.join('\n');
}

const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const vnDisplayDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const vnDisplayDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const vnDisplayDateTimeSecFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const vnDateTimeLocalFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Formats any valid Date or ISO string into 'YYYY-MM-DD' in Vietnam timezone ('Asia/Ho_Chi_Minh').
 * Eliminates manual +7h offset bugs (GMT+14 double-offset) when comparing calendar dates.
 */
export function toVietnamDateStr(dateInput: unknown): string {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(String(dateInput));
  if (Number.isNaN(d.getTime())) return '';
  const parts = vnDateFormatter.formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) return '';
  return `${year}-${month}-${day}`;
}

export function formatVietnamDate(dateInput: unknown, fallback = '—'): string {
  if (!dateInput) return fallback;
  const d = dateInput instanceof Date ? dateInput : new Date(String(dateInput));
  if (Number.isNaN(d.getTime())) return fallback;
  return vnDisplayDateFormatter.format(d);
}

export function formatVietnamDateTime(
  dateInput: unknown,
  options?: { withSeconds?: boolean; fallback?: string }
): string {
  const fallback = options?.fallback ?? '—';
  if (!dateInput) return fallback;
  const d = dateInput instanceof Date ? dateInput : new Date(String(dateInput));
  if (Number.isNaN(d.getTime())) return fallback;
  return (options?.withSeconds ? vnDisplayDateTimeSecFormatter : vnDisplayDateTimeFormatter).format(d);
}

/**
 * Formats a Date/ISO instant as 'YYYY-MM-DDTHH:mm' in Asia/Ho_Chi_Minh for
 * <input type="datetime-local"> regardless of the browser's timezone.
 */
export function toVietnamDateTimeLocalValue(dateInput: unknown): string {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(String(dateInput));
  if (Number.isNaN(d.getTime())) return '';
  const parts = vnDateTimeLocalFormatter.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const rawHour = get('hour');
  const hour = rawHour === '24' ? '00' : rawHour;
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const minute = get('minute');
  if (!year || !month || !day || !hour || !minute) return '';
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Parses a <input type="datetime-local"> value as Vietnam local time (+07:00).
 */
export function parseVietnamDateTimeLocal(value: string): Date | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const normalized = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const parsed = new Date(`${normalized}+07:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

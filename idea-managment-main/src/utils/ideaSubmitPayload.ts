import { toVietnamDateStr } from './ideaTextParser';
import { Idea } from '../types';

const DATE_FIELDS = ['rewardApprovalDate', 'expectedCompletionDate', 'signedDate', 'fbPostedDate'] as const;
const NUMERIC_FIELDS = ['benefitValue', 'rewardAmount'] as const;

/** Chuẩn hoá dữ liệu form ý tưởng trước khi gửi lên API. */
export function buildIdeaSubmitPayload(formData: Partial<Idea>, original?: Partial<Idea>): Record<string, any> {
  const submitData: any = { ...formData };

  // Ô ngày bị xoá phải gửi null: JSON.stringify bỏ qua key undefined, khiến
  // server giữ nguyên ngày cũ.
  for (const field of DATE_FIELDS) {
    const raw = submitData[field];
    const date = raw instanceof Date ? raw : raw ? new Date(raw) : null;
    submitData[field] = !date || Number.isNaN(date.getTime()) ? null
      : field === 'rewardApprovalDate' ? date.toISOString()
      : toVietnamDateStr(date) + 'T00:00:00.000Z';
  }

  // Ô tiền để trống -> null (khác 0 theo DECISIONS.md §3).
  for (const field of NUMERIC_FIELDS) {
    if (!(field in submitData)) continue;
    const raw = submitData[field];
    if (raw === '' || raw === null || raw === undefined) {
      submitData[field] = null;
    } else if (typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw.trim())) {
      submitData[field] = Number(raw.trim());
    }
  }

  // Enum phương thức tính thưởng bị xoá -> null (backend $unset).
  if ('rewardCalculationMethod' in submitData) {
    const rawMethod = submitData.rewardCalculationMethod;
    if (rawMethod === '' || rawMethod === null || rawMethod === undefined) {
      submitData.rewardCalculationMethod = null;
    }
  }

  // Legacy records may omit fbPosted; treat undefined/null/false identically.
  if ('fbPosted' in submitData) {
    submitData.fbPosted = Boolean(submitData.fbPosted);
  }

  const isBase64 = (val: any) => typeof val === 'string' && val.startsWith('data:image');

  if (submitData.beforeImage === '' || submitData.beforeImage === null) {
    submitData.beforeImage = null;
  } else if (!isBase64(submitData.beforeImage)) {
    delete submitData.beforeImage;
  }

  if (submitData.afterImage === '' || submitData.afterImage === null) {
    submitData.afterImage = null;
  } else if (!isBase64(submitData.afterImage)) {
    delete submitData.afterImage;
  }

  if (!original) return submitData;

  const previous = buildIdeaSubmitPayload(original);
  const patch: Record<string, unknown> = { __v: original.__v ?? 0 };
  for (const [key, value] of Object.entries(submitData)) {
    if (key === 'fbPosted') {
      if (Boolean(previous[key]) !== Boolean(value)) {
        patch[key] = Boolean(value);
      }
      continue;
    }
    if (JSON.stringify(previous[key]) !== JSON.stringify(value)) {
      patch[key] = value ?? null;
    }
  }
  return patch;
}

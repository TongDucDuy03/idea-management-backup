import { toVietnamDateStr } from './ideaTextParser';
import { Idea } from '../types';

const DATE_FIELDS = ['rewardApprovalDate', 'expectedCompletionDate', 'signedDate', 'fbPostedDate'] as const;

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
    if (JSON.stringify(previous[key]) !== JSON.stringify(value)) {
      patch[key] = value ?? null;
    }
  }
  return patch;
}

import mongoose from 'mongoose';
import Idea, { IIdea } from '../models/Idea';
import ImportSession, { IImportSession } from '../models/ImportSession';
import { ensureIdeaImagePaths } from './imageStorageService';

export type RealtimeSource = 'ideas' | 'imports';

export interface RealtimeQueryParams {
  from?: Date;
  to?: Date;
  since?: Date;
  after?: string;
  limit: number;
  status?: string;
  department?: string;
  source: RealtimeSource;
  /** Base URL for image URLs, e.g. https://server-cong-ty */
  baseUrl: string;
  /** Include base64 beforeImage/afterImage in response (default false) */
  includeBase64?: boolean;
}

export interface RealtimeResult {
  data: any[];
  cursor?: string;
  nextCursor?: string;
}

export class InvalidRealtimeCursor extends Error {
  constructor() { super('invalid_after'); }
}

/** Keep the legacy ISO cursor, plus an exact position when multiple rows share a timestamp. */
function pagePosition(date: unknown, id: unknown) {
  const parsed = date instanceof Date ? date : date ? new Date(String(date)) : null;
  if (parsed && Number.isFinite(parsed.getTime())) {
    return { cursor: parsed.toISOString(), nextCursor: `${parsed.getTime()}.${id}` };
  }
  // Dòng thiếu ngày đứng đầu danh sách. Client cũ chỉ dùng since cần một mốc để đi tiếp
  // sang các dòng có ngày, nếu không sẽ nhận lại trang đầu mãi.
  return { cursor: new Date(0).toISOString(), nextCursor: `null.${id}` };
}

function timeQuery(field: 'submissionDate' | 'createdAt', { from, to, since, after }: RealtimeQueryParams) {
  const query: Record<string, any> = {};
  const bounds: Record<string, Date> = {};
  if (to) bounds.$lte = to;
  if (after !== undefined) {
    const match = /^(null|-?\d{1,16})\.([a-f\d]{24})$/i.exec(after);
    if (!match) throw new InvalidRealtimeCursor();
    const cursorId = new mongoose.Types.ObjectId(match[2]);
    if (from) bounds.$gte = from;
    if (match[1].toLowerCase() === 'null') {
      const dateBranch: Record<string, unknown> = { $type: 'date', ...bounds };
      if (from) {
        query[field] = dateBranch;
      } else {
        query.$or = [
          { [field]: null, _id: { $gt: cursorId } },
          { [field]: dateBranch },
        ];
      }
      return query;
    }
    const time = new Date(Number(match[1]));
    if (Number.isNaN(time.getTime())) throw new InvalidRealtimeCursor();
    query.$or = [
      { [field]: { $gt: time } },
      { [field]: time, _id: { $gt: cursorId } },
    ];
  } else if (since) {
    // Keep the legacy inclusive timestamp contract; use after for exact continuation.
    bounds.$gte = since;
  } else if (from) {
    bounds.$gte = from;
  }
  if (Object.keys(bounds).length) query[field] = bounds;
  return query;
}

const buildImageUrl = (rawPath: string | undefined, assetBaseUrl: string): string | null => {
  if (!rawPath) return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;

  // Nếu DB đã lưu full URL: chuẩn hóa http:// thành https://
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }

  const base = (assetBaseUrl || '').replace(/\/$/, '');
  if (!base) return null;

  const pathPart = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${pathPart}`;
};

export const fetchRealtimeData = async (
  params: RealtimeQueryParams
): Promise<RealtimeResult> => {
  if (params.source === 'imports') {
    return fetchImportSessions(params);
  }

  return fetchIdeas(params);
};

const fetchIdeas = async (params: RealtimeQueryParams): Promise<RealtimeResult> => {
  const { limit, status, department } = params;
  const query = timeQuery('submissionDate', params);

  if (status) {
    query.status = status;
  }

  if (department) {
    query.department = department;
  }

  const ideas: IIdea[] = await Idea.find(query)
    .sort({ submissionDate: 1, _id: 1 })
    .limit(limit)
    .lean();

  const last = ideas[ideas.length - 1];

  const includeBase64 = params.includeBase64 === true;
  const assetBaseUrl = params.baseUrl;

  const data = await Promise.all(
    ideas.map(async (raw) => {
      const paths = await ensureIdeaImagePaths(raw as any);
      const beforeImagePath = paths.beforeImagePath ?? (raw as any).beforeImagePath;
      const afterImagePath = paths.afterImagePath ?? (raw as any).afterImagePath;

      const item: Record<string, any> = { ...raw };

      // Ưu tiên path; nếu path là full URL http:// thì buildImageUrl sẽ chuẩn hóa sang https://
      item.beforeImageUrl = buildImageUrl(
        beforeImagePath ?? (raw as any).beforeImagePath,
        assetBaseUrl
      );
      item.afterImageUrl = buildImageUrl(
        afterImagePath ?? (raw as any).afterImagePath,
        assetBaseUrl
      );
      if (!includeBase64) {
        delete item.beforeImage;
        delete item.afterImage;
      }
      return item;
    })
  );

  return {
    data,
    ...(last ? pagePosition(last.submissionDate, last._id) : {}),
  };
};

const fetchImportSessions = async (
  params: RealtimeQueryParams
): Promise<RealtimeResult> => {
  const sessions: IImportSession[] = await ImportSession.find(timeQuery('createdAt', params))
    .sort({ createdAt: 1, _id: 1 })
    .limit(params.limit)
    .lean();

  const last = sessions[sessions.length - 1];

  return {
    data: sessions,
    ...(last ? pagePosition(last.createdAt, last._id) : {}),
  };
};


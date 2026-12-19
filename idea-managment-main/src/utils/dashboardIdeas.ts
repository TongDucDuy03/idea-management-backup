import api from '../api/config';
import { Idea } from '../types';

interface IdeaPage {
  ideas: Idea[];
  nextCursor: string | null;
}

/** Fetch one page at a time. Never publish partial totals when a later page fails. */
export async function loadDashboardIdeas(isViewOnly: boolean, signal?: AbortSignal): Promise<Idea[]> {
  const path = isViewOnly ? '/ideas/public' : '/ideas';
  const rows: Idea[] = [];
  let cursor: string | null = 'start';
  let retried = false;
  do {
    try {
      const response = await api.get<IdeaPage>(path, { params: { cursor }, signal });
      const page: IdeaPage = response.data;
      if (!Array.isArray(page.ideas) || (page.nextCursor !== null &&
        (!page.nextCursor || page.nextCursor === 'start' || (cursor !== 'start' && page.nextCursor >= cursor)))) {
        throw new Error('Dữ liệu phân trang không hợp lệ');
      }
      rows.push(...page.ideas);
      cursor = page.nextCursor;
      retried = false;
    } catch (error: any) {
      if (!isViewOnly || error.response?.status !== 429 || retried || signal?.aborted) throw error;
      retried = true;
      const delay = Number(error.response.headers?.['retry-after'] || error.response.data?.retryAfterSeconds);
      if (!(delay > 0 && delay <= 60)) throw error;
      await new Promise<void>(resolve => {
        const finish = () => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', finish);
          resolve();
        };
        const timer = setTimeout(finish, delay * 1000);
        signal?.addEventListener('abort', finish);
      });
      if (signal?.aborted) throw error;
    }
  } while (cursor !== null);
  return rows.sort((a, b) => Date.parse(String(b.submissionDate)) - Date.parse(String(a.submissionDate)));
}

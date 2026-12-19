import { FilterQuery } from 'mongoose';
import Idea, { IIdea } from '../models/Idea';

const PAGE_SIZE = 1000;

// Scan the _id index, not an offset: inserting a newer idea cannot shift later pages.
// The dashboard orders by submissionDate after downloading the complete sequence.
export async function readIdeaCursorPage(
  cursor: unknown,
  filter: FilterQuery<IIdea>,
  projection?: string
) {
  if (typeof cursor !== 'string' || (cursor !== 'start' && !/^[a-f\d]{24}$/i.test(cursor))) {
    return null;
  }
  const query = Idea.find(cursor === 'start' ? filter : { ...filter, _id: { $lt: cursor } })
    .sort({ _id: -1 })
    .limit(PAGE_SIZE + 1);
  if (projection) query.select(projection);
  const ideas = await query.lean();
  const hasMore = ideas.length > PAGE_SIZE;
  if (hasMore) ideas.pop();
  return { ideas, nextCursor: hasMore ? String(ideas[PAGE_SIZE - 1]._id) : null };
}

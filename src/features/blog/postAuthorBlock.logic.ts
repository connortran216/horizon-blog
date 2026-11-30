/**
 * The rules of the author block at the end of a post that need no DOM: which author it is about
 * and which of the author's other posts it lists.
 */

import { isFollowableId } from '../follow/follow.api'

/** The most other posts the block lists. */
export const AUTHOR_BLOCK_POST_LIMIT = 2

/** The summaries page the block asks for: the current post can be among them, so one extra. */
export const AUTHOR_BLOCK_PAGE_SIZE = AUTHOR_BLOCK_POST_LIMIT + 1

/** No block for a missing or out-of-range owner id. */
export const authorBlockVisible = ({ authorId }: { authorId?: number | null }): boolean =>
  isFollowableId(authorId)

/** The author's posts without the one being read, capped. */
export const otherPostsFor = <T extends { id: string | number }>(
  posts: readonly T[],
  currentId: string | number | undefined,
  limit: number = AUTHOR_BLOCK_POST_LIMIT,
): T[] => posts.filter((post) => String(post.id) !== String(currentId)).slice(0, limit)

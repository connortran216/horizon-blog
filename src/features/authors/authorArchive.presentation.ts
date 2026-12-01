/**
 * The author archive's map onto the design system's post contract.
 *
 * The archive is served post summaries, so the excerpt is the one the API
 * derived - the same rule the `/blog` cards use - and there is no cover field at
 * all. Both of those are decisions, not details, and they live here so the page
 * can stay composition.
 */

import { toPublicPostPath, type BlogPostSummary } from '../../core'
import type { PostSummary } from '../../design-system'
import { postExcerptFrom } from '../blog/postSummary.presentation'
import type { AuthorArchiveUser } from './authors.types'

/**
 * One archived post as a row.
 *
 * The author is dropped: the page is that author's archive and their name is in
 * the heading beside the list, so repeating it on every row spends a line of
 * metadata saying something the reader already knows.
 *
 * The date is the update date, which is what this list has always shown - a
 * post with no `publishedAt` is still a post the reader can open, and the
 * design system labels an update date as one rather than passing it off as a
 * publication date. A post with no excerpt shows none: `DESIGN.md` forbids
 * invented content.
 */
export function toAuthorPostSummary(post: BlogPostSummary): PostSummary {
  return {
    id: String(post.id),
    href: toPublicPostPath(post.id),
    title: post.title,
    excerpt: postExcerptFrom(post),
    cover: null,
    tags: post.tags ?? [],
    metadata: {
      author: null,
      publishedAt: post.publishedAt ?? null,
      updatedAt: post.updatedAt,
    },
  }
}

export interface AuthorArchiveFact {
  readonly kind: 'posts' | 'role'
  readonly label: string
}

/**
 * The facts under an author's name.
 *
 * The published count is omitted entirely while the list is loading or has
 * failed, rather than shown as "..." - an ellipsis where a number belongs reads
 * as a number the page is hiding, and a count that turns out to be wrong is
 * worse than a count that arrives a moment later.
 *
 * There are no follower or following counts. This page used to print "18.2k
 * followers" and "760 following" from two constants in its own source; Horizon
 * has no following feature, so those were not slow data, they were fiction.
 */
export function authorArchiveFacts(totalPosts: number | null): AuthorArchiveFact[] {
  const facts: AuthorArchiveFact[] = [{ kind: 'role', label: 'Public writer on Horizon' }]

  if (totalPosts !== null && Number.isFinite(totalPosts) && totalPosts >= 0) {
    facts.push({
      kind: 'posts',
      label: `${new Intl.NumberFormat('en-US').format(totalPosts)} ${
        totalPosts === 1 ? 'published blog' : 'published blogs'
      }`,
    })
  }

  return facts
}

/** The author, as the design system's identity contract sees them. */
export function toAuthorIdentity(author: AuthorArchiveUser) {
  return { name: author.name, avatarUrl: author.avatar_url ?? null }
}

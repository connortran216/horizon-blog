import { toPublicPostPath } from '../../../core'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import {
  generateMarkdownExcerpt,
  mapApiPostToSummary,
} from '../../../core/utils/blog-mapping.utils'

/** The same length the gateway's `og:description` uses. */
export const SHARED_EXCERPT_LENGTH = 180

export interface PublishedLinks {
  publicUrl: string
  publicPath: string
  /** Only for an account that may read its own analytics. */
  analyticsPath?: string
}

export const publishedLinks = (
  post: Pick<PublicPostRecord, 'id'>,
  origin: string,
  canViewAnalytics: boolean,
): PublishedLinks => {
  const publicPath = toPublicPostPath(post.id)

  return {
    publicUrl: `${origin}${publicPath}`,
    publicPath,
    ...(canViewAnalytics ? { analyticsPath: `/analytics/blog/${post.id}` } : {}),
  }
}

export interface SharedCardFields {
  title: string
  excerpt: string
  /** A `media://` token or a URL; the card resolves it. */
  coverRef?: string
  host: string
}

export const sharedCardFields = (post: PublicPostRecord, origin: string): SharedCardFields => {
  // The gateway's precedence: the post's own description, else an excerpt of the content. A
  // description is read defensively because not every API version carries one.
  const raw = (post as { description?: unknown }).description
  const description = typeof raw === 'string' ? raw.trim() : ''
  let host = origin
  try {
    host = new URL(origin).host
  } catch {
    // An origin that does not parse is shown as given.
  }

  return {
    title: post.title,
    excerpt: description || generateMarkdownExcerpt(post.content_markdown, SHARED_EXCERPT_LENGTH),
    coverRef: mapApiPostToSummary(post).featuredImage,
    host,
  }
}

/** A post that is not live has nothing to celebrate: go back to the publish page. */
export const publishedRedirect = (post: Pick<PublicPostRecord, 'status'>): null | 'publish' =>
  post.status === 'published' ? null : 'publish'

/** A usable post id from the query string: a positive integer, else nothing. */
export const publishedPostId = (raw: string | null): string | null =>
  raw !== null && /^[1-9]\d*$/.test(raw) ? raw : null

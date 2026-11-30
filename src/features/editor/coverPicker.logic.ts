/**
 * The rules of the cover picker that need no DOM: which images of the post can be the cover,
 * whether the post links images that cannot, and what each failed save says.
 */

import { ApiError } from '../../core/services/api.service'
import { parseMediaIdsFromMarkdown } from '../media/media.tokens'
import { isCoverId } from './cover.api'

export interface CoverCandidate {
  mediaId: number
  /** Position among the post's images, from 1. `0` for a cover the Markdown no longer holds. */
  index: number
  caption?: string
  /** The current cover is no longer in the Markdown. */
  stale: boolean
}

/** A backend `Retry-After` longer than this is not waited out. */
export const COVER_RETRY_AFTER_MAX_MS = 60_000
/** The wait when a 429 carried no `Retry-After`. */
export const COVER_RETRY_AFTER_DEFAULT_MS = 3000

const IMAGE_WITH_MEDIA = /!\[[^\]]*\]\(\s*<?media:\/\/(\d+)>?(?:\s+"([^"]*)")?\s*\)/g
const MARKDOWN_IMAGE = /!\[[^\]]*\]\(\s*<?([^\s>)]+)/g
const HTML_IMAGE = /<img\b[^>]*?\bsrc=["']([^"']+)["']/gi

const captionsByMediaId = (markdown: string): Map<number, string> => {
  const captions = new Map<number, string>()
  for (const match of markdown.matchAll(IMAGE_WITH_MEDIA)) {
    const id = Number(match[1])
    const title = match[2]?.trim()
    if (title && !captions.has(id)) captions.set(id, title)
  }

  return captions
}

/**
 * The post's own images in order of first appearance, then a current cover the Markdown no
 * longer holds (first, marked stale). Ids that are not positive integers are not candidates:
 * the backend only knows numeric media ids.
 */
export const coverCandidates = (
  markdown: string,
  currentCoverId: number | null,
): CoverCandidate[] => {
  const captions = captionsByMediaId(markdown)
  const ids = parseMediaIdsFromMarkdown(markdown)
    .filter((id) => /^\d+$/.test(id))
    .map(Number)
    .filter(isCoverId)
  const listed: CoverCandidate[] = ids.map((mediaId, position) => ({
    mediaId,
    index: position + 1,
    ...(captions.has(mediaId) ? { caption: captions.get(mediaId) } : {}),
    stale: false,
  }))

  if (currentCoverId === null || ids.includes(currentCoverId)) return listed

  return [{ mediaId: currentCoverId, index: 0, stale: true }, ...listed]
}

/** The post links an image that is not one of its own uploads, so it cannot be the cover. */
export const hasExternalImages = (markdown: string): boolean => {
  const sources = [
    ...Array.from(markdown.matchAll(MARKDOWN_IMAGE), (match) => match[1]),
    ...Array.from(markdown.matchAll(HTML_IMAGE), (match) => match[1]),
  ]

  return sources.some((source) => /^(https?:)?\/\//i.test(source))
}

export type CoverFailureKind =
  | 'media-missing'
  | 'post-missing'
  | 'forbidden'
  | 'rate-limited'
  | 'offline'
  | 'failed'

export interface CoverFailure {
  kind: CoverFailureKind
  message: string
  /** Only for `rate-limited`. */
  waitMs?: number
}

export const coverWaitMs = (error: unknown): number =>
  error instanceof ApiError && error.retryAfterMs !== undefined
    ? Math.min(error.retryAfterMs, COVER_RETRY_AFTER_MAX_MS)
    : COVER_RETRY_AFTER_DEFAULT_MS

export const coverRateLimitText = (waitMs: number): string => {
  const seconds = Math.max(1, Math.ceil(waitMs / 1000))

  return `Too many changes at once. Try again in ${seconds} second${seconds === 1 ? '' : 's'}.`
}

/** The failure a save ended in, and the sentence the field shows for it. */
export const coverErrorText = (error: unknown): CoverFailure => {
  if (error instanceof ApiError) {
    if (error.status === 404 && error.message === 'Media not found') {
      return { kind: 'media-missing', message: 'That image is no longer in this post.' }
    }
    if (error.status === 404 && error.message === 'Post not found') {
      return { kind: 'post-missing', message: 'This post could not be found.' }
    }
    if (error.status === 403) {
      return { kind: 'forbidden', message: "You can't change this post's cover." }
    }
    if (error.status === 429) {
      const waitMs = coverWaitMs(error)

      return { kind: 'rate-limited', message: coverRateLimitText(waitMs), waitMs }
    }
    if (error.status === 0) {
      return {
        kind: 'offline',
        message: 'Cover could not be saved. Check your connection and choose again.',
      }
    }

    return { kind: 'failed', message: 'Cover could not be saved.' }
  }

  // A fetch that never reached the server rejects with a TypeError rather than an ApiError.
  if (error instanceof TypeError) {
    return {
      kind: 'offline',
      message: 'Cover could not be saved. Check your connection and choose again.',
    }
  }

  return { kind: 'failed', message: 'Cover could not be saved.' }
}

/**
 * The rules of AI suggestions that need no DOM. Everything the model sends is untrusted text:
 * tag names go through the manual tag input's own rules before they can be added, and the
 * description is made inert (no Markdown or HTML syntax survives) before it can enter the body.
 */

import { addTag, normalizeTag } from '../../../design-system'
import { ApiError, ApiTimeoutError } from '../../../core/services/api.service'
import { extractArticleCoverImage } from '../../blog/articleCoverImage.logic'
import { cleanAppText } from '../../../core/utils/text.utils'
import { MAX_TAG_LENGTH } from '../tagRules'
import type { SuggestionsErrorState } from './suggestions.types'

export const DESCRIPTION_MAX_LENGTH = 160
/** One token refills every 20 s on the backend, so a 429 without `Retry-After` waits that long. */
export const SUGGESTIONS_RETRY_AFTER_DEFAULT_MS = 20_000
/** A `Retry-After` longer than this is not waited out. */
export const SUGGESTIONS_RETRY_AFTER_MAX_MS = 60_000

export const UNAVAILABLE_TEXT = "AI suggestions aren't available right now."
export const BUSY_TEXT = 'AI suggestions are busy, try again shortly.'
export const RELOAD_NOTICE = 'Saved. Reload the page to see the latest version.'
export const UNDO_FAILED_TEXT =
  "Couldn't remove it because the text has changed. Edit it in the editor."
export const FORBIDDEN_TEXT = "You can't change this post."
export const SAVE_FAILED_TEXT = "Couldn't save that change. Try again."

/**
 * A suggested tag as the editor's tag field would hold it: invisible and bidi controls removed,
 * whitespace collapsed, lower case. Empty when nothing usable is left or it is over the limit.
 */
export const suggestedTagName = (raw: unknown): string => {
  const name = normalizeTag(cleanAppText(raw)).toLowerCase()

  return name.length === 0 || name.length > MAX_TAG_LENGTH ? '' : name
}

export interface SuggestedTags {
  existing: string[]
  fresh: string[]
}

/**
 * The offered tags in the model's order, split into tags that already exist on Horizon and new
 * ones. Dropped: empty names, names over the editor's limit, names already on the post, repeats.
 */
export const groupSuggestedTags = (
  tags: readonly { name: string; existing: boolean }[],
  currentTags: readonly string[],
): SuggestedTags => {
  const seen = new Set(currentTags.map((tag) => tag.toLowerCase()))
  const grouped: SuggestedTags = { existing: [], fresh: [] }

  for (const tag of tags) {
    const name = suggestedTagName(tag.name)
    if (!name || seen.has(name)) continue
    seen.add(name)
    ;(tag.existing ? grouped.existing : grouped.fresh).push(name)
  }

  return grouped
}

/** Add a suggested tag with the manual input's own validation; the list is unchanged if refused. */
export const withSuggestedTag = (tags: readonly string[], raw: string): string[] => {
  const name = suggestedTagName(raw)
  if (!name) return [...tags]

  return addTag({ tags, candidate: name, maxLength: MAX_TAG_LENGTH }).tags.map((tag) =>
    tag.toLowerCase(),
  )
}

export const withoutSuggestedTag = (tags: readonly string[], name: string): string[] =>
  tags.filter((tag) => tag.toLowerCase() !== name.toLowerCase())

const SYNTAX_CHARACTERS = /[\\`*_[\]<>|~#]/g
const LEADING_MARKER = /^(?:[-+=>]+(?:\s+|$)|\d{1,9}[.)](?:\s+|$))/

/**
 * The description as a sentence that cannot become anything but text: the characters that carry
 * Markdown or HTML syntax are removed (not backslash-escaped: the excerpt builders keep
 * backslashes), a leading list or quote marker is stripped, whitespace and newlines collapse to
 * single spaces, invisible controls go, and the length is capped at a word boundary. A bare URL
 * stays text. Empty when nothing is left.
 */
export const inertDescription = (raw: unknown): string => {
  if (typeof raw !== 'string') return ''

  let text = cleanAppText(raw.replace(/\s+/g, ' ')).replace(SYNTAX_CHARACTERS, '')
  text = text.replace(/\s+/g, ' ').trim()
  while (LEADING_MARKER.test(text)) text = text.replace(LEADING_MARKER, '').trim()

  const characters = Array.from(text)
  if (characters.length <= DESCRIPTION_MAX_LENGTH) return text

  const cut = characters.slice(0, DESCRIPTION_MAX_LENGTH).join('')
  if (characters[DESCRIPTION_MAX_LENGTH] === ' ') return cut.trim()
  const boundary = cut.lastIndexOf(' ')

  return (boundary > 0 ? cut.slice(0, boundary) : cut).trim()
}

const BLOCK_SEPARATOR = /(\n\s*\n)/

/**
 * Put the description in as a paragraph of its own: after the cover image and its caption when
 * the body opens with one (so the reader still lifts the same cover and does not take the
 * description for a caption), otherwise at the top. `previous` is the exact Markdown before.
 */
export const insertDescription = (
  markdown: string,
  description: string,
): { next: string; previous: string } => {
  const previous = markdown
  if (markdown.trim().length === 0) return { next: description, previous }

  const lifted = extractArticleCoverImage(markdown)
  if (!lifted) return { next: `${description}\n\n${markdown}`, previous }

  // Tokens alternate block, separator, block ...: find where the cover (and caption) end.
  const tokens = markdown.split(BLOCK_SEPARATOR)
  let remaining = lifted.caption === undefined ? 1 : 2
  let end = 0
  for (let index = 0; index < tokens.length && remaining > 0; index += 1) {
    end += tokens[index].length
    if (index % 2 === 0 && tokens[index].trim().length > 0) remaining -= 1
  }
  const rest = markdown.slice(end).replace(/^\s+/, '')

  return {
    next: `${markdown.slice(0, end).trimEnd()}\n\n${description}${rest ? `\n\n${rest}` : ''}`,
    previous,
  }
}

export const suggestionsWaitMs = (error: unknown): number =>
  error instanceof ApiError && error.retryAfterMs !== undefined
    ? Math.min(error.retryAfterMs, SUGGESTIONS_RETRY_AFTER_MAX_MS)
    : SUGGESTIONS_RETRY_AFTER_DEFAULT_MS

export const rateLimitText = (waitMs: number): string => {
  const seconds = Math.max(1, Math.ceil(waitMs / 1000))

  return `Try again in ${seconds} second${seconds === 1 ? '' : 's'}.`
}

const RETRY: SuggestionsErrorState = { kind: 'retry', message: "Couldn't get suggestions." }
const TIMEOUT: SuggestionsErrorState = {
  kind: 'timeout',
  message: 'That took too long. Try again.',
}
const OFFLINE: SuggestionsErrorState = {
  kind: 'offline',
  message: "Couldn't reach the server. Try again.",
}

/** What a failed request means for the panel. 503 is configuration, not a transient error. */
export const suggestionsErrorState = (error: unknown): SuggestionsErrorState => {
  if (error instanceof ApiTimeoutError) return TIMEOUT
  if (error instanceof ApiError) {
    if (error.status === 503) {
      // Busy carries Retry-After and is waited out like a 429; off has none and is permanent.
      if (error.retryAfterMs !== undefined) {
        return { kind: 'busy', message: BUSY_TEXT, waitMs: suggestionsWaitMs(error) }
      }

      return { kind: 'unavailable', message: UNAVAILABLE_TEXT }
    }
    if (error.status === 502) return RETRY
    if (error.status === 422) {
      return { kind: 'empty-post', message: 'Add a title or some content first.' }
    }
    if (error.status === 429) {
      const waitMs = suggestionsWaitMs(error)

      return { kind: 'rate-limited', message: rateLimitText(waitMs), waitMs }
    }
    if (error.status === 403) {
      return { kind: 'forbidden', message: "You can't ask for suggestions on this post." }
    }
    if (error.status === 404 && error.message === 'Post not found') {
      return { kind: 'post-missing', message: 'This post could not be found.' }
    }
    if (error.status === 0) return OFFLINE

    return RETRY
  }

  return error instanceof TypeError ? OFFLINE : RETRY
}

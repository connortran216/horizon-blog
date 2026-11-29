/**
 * The rules of the navbar search that need no DOM: when a query may be sent, which state the panel
 * is in, and the two strings built from a result. The query is sent as typed (trimmed): the server
 * normalises it, and matching is exact on diacritics, so nothing here folds accents.
 */

import { ApiError } from '../../core/services/api.service'
import { pluralise } from '../../design-system'
import type { SiteSearchResult } from './search.types'

/** One letter matches almost everything and costs a request per keystroke against the rate limit. */
export const SEARCH_MIN_CHARS = 2
/** The backend's limit (runes, after normalisation). */
export const SEARCH_MAX_CHARS = 100
/**
 * The backend's /search bucket refills one token per second (burst 20) and an aborted request still
 * costs a token, so the quiet time before a request is long, and grows while the reader keeps
 * typing past requests that were already sent.
 */
export const SEARCH_DEBOUNCE_MS = 450
/** Added to the quiet time each time a request in flight is aborted by a newer keystroke. */
export const SEARCH_DEBOUNCE_STEP_MS = 250
/** The quiet time never grows past this, so a reader who pauses is always answered within it. */
export const SEARCH_DEBOUNCE_MAX_MS = 1000

/** How long "Try again" stays disabled after a 429 that carried no `Retry-After`. */
export const SEARCH_RETRY_AFTER_DEFAULT_MS = 1000

/** The wait a 429 asks for, from its `Retry-After` header, or the default. */
export const rateLimitWaitMs = (error: unknown): number =>
  error instanceof ApiError && error.retryAfterMs !== undefined
    ? error.retryAfterMs
    : SEARCH_RETRY_AFTER_DEFAULT_MS

/** The backend answers 400 for these literal words, which a reader can legitimately type. */
const RESERVED_QUERIES = new Set(['undefined', 'null'])

export interface SearchQuery {
  /** Trimmed and capped, exactly what is sent. */
  q: string
  requestable: boolean
  /** Long enough, but a value the backend refuses: shown as "nothing found" without a request. */
  rejected: boolean
}

export const searchQuery = (input: string): SearchQuery => {
  const q = Array.from(input.trim()).slice(0, SEARCH_MAX_CHARS).join('').trimEnd()
  const longEnough = Array.from(q).length >= SEARCH_MIN_CHARS
  const rejected = longEnough && (q.includes('\u0000') || RESERVED_QUERIES.has(q.toLowerCase()))

  return { q, requestable: longEnough && !rejected, rejected }
}

export type SearchStatus = 'hint' | 'loading' | 'results' | 'empty' | 'rate-limited' | 'error'

export interface SearchStatusInput {
  input: string
  loading: boolean
  error: unknown
  result: SiteSearchResult | null
}

export const hasSearchResults = (result: SiteSearchResult): boolean =>
  result.posts.length > 0 || result.authors.length > 0 || result.topics.length > 0

export const searchStatus = ({
  input,
  loading,
  error,
  result,
}: SearchStatusInput): SearchStatus => {
  const query = searchQuery(input)

  if (query.rejected) return 'empty'
  if (!query.requestable) return 'hint'
  if (loading) return 'loading'
  if (error) return error instanceof ApiError && error.status === 429 ? 'rate-limited' : 'error'
  if (!result) return 'loading'

  return hasSearchResults(result) ? 'results' : 'empty'
}

/** "2 blogs, 1 author and 1 topic found." Groups with nothing in them are left out. */
export const searchAnnouncement = (result: SiteSearchResult): string => {
  const parts = [
    result.posts.length > 0 ? pluralise(result.posts.length, 'blog') : null,
    result.authors.length > 0 ? pluralise(result.authors.length, 'author') : null,
    result.topics.length > 0 ? pluralise(result.topics.length, 'topic') : null,
  ].filter((part): part is string => part !== null)

  if (parts.length === 0) return ''
  if (parts.length === 1) return `${parts[0]} found.`

  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]} found.`
}

/** The full, paginated blog search. */
export const fullSearchPath = (q: string): string =>
  q === '' ? '/blog' : `/blog?${new URLSearchParams({ q }).toString()}`

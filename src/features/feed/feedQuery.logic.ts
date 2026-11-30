import type { PostLanguage } from '../../core/types/blog.types'
import type { LanguagePriority } from '../../core/utils/language-priority'
import type { LanguageDividerInput } from '../blog/languageDivider.logic'
import type { FeedKind } from './feed.types'

/** `latest` is the public list and is never written to the URL. */
export type FeedTab = FeedKind | 'latest'

export type AuthSettled = 'loading' | 'signed-in' | 'guest'

/** The /blog filters a personal feed does not take; they leave the URL when a personal tab is chosen. */
export const FEED_FILTER_KEYS = ['q', 'tags', 'topic', 'language', 'sort'] as const

export const isFeedKind = (value: unknown): value is FeedKind =>
  value === 'for-you' || value === 'following'

export interface FeedRead {
  /** The tab to show. A guest, an invalid value and no value are all `latest`. */
  feed: FeedTab
  /** Query keys to drop with `replace` before any request is made. */
  strip: string[]
}

/**
 * The feed tab held in `?feed=`. An empty, unknown or guest value is reported in `strip` and never
 * becomes a tab, so it is never sent. With `blogFilters` (the /blog page) a personal tab also strips
 * the filters the feeds do not take, once the session is known to be signed in. While it is loading
 * a valid value is kept, not judged, so a signed-in reader's reload does not lose the tab and a
 * guest's filters are not lost before their `feed` is.
 */
export const readFeed = (
  searchParams: URLSearchParams,
  { auth, blogFilters = false }: { auth: AuthSettled; blogFilters?: boolean },
): FeedRead => {
  const raw = searchParams.get('feed')
  const strip: string[] = []
  const requested = isFeedKind(raw) ? raw : null

  if (raw !== null && (requested === null || auth === 'guest')) strip.push('feed')

  const feed: FeedTab = requested && auth !== 'guest' ? requested : 'latest'

  // Only a signed-in reader's personal tab drops filters: a guest keeps them and loses `feed` alone.
  if (blogFilters && feed !== 'latest' && auth === 'signed-in') {
    const filters = FEED_FILTER_KEYS.filter((key) => searchParams.has(key))
    strip.push(...filters)
    // A page number of a filtered list does not point at anything in the feed.
    if (filters.length > 0 && searchParams.has('page')) strip.push('page')
  }

  return { feed, strip }
}

/** A copy of the query with the given keys removed. */
export const withoutKeys = (searchParams: URLSearchParams, keys: readonly string[]) => {
  const next = new URLSearchParams(searchParams)
  for (const key of keys) next.delete(key)
  return next
}

/** The query after choosing a tab: `feed` set (Latest has none), `page` and the filters cleared. */
export const writeFeed = (searchParams: URLSearchParams, feed: FeedTab): URLSearchParams => {
  const next = withoutKeys(searchParams, ['page', ...FEED_FILTER_KEYS])
  if (feed === 'latest') next.delete('feed')
  else next.set('feed', feed)
  return next
}

/**
 * The input of `languageDividerPlacement` for a feed. A personalised For you has up to four runs
 * (interests first, then language inside each part), so there is no single boundary to draw:
 * `grouped: false`. Following and an unpersonalised For you are grouped by language like Latest.
 */
export const feedDividerInput = ({
  feed,
  personalized,
  echo,
  posts,
  page,
}: {
  feed: FeedKind
  personalized: boolean | undefined
  echo: LanguagePriority | undefined
  posts: ReadonlyArray<{ language?: PostLanguage | null }>
  page: number
}): LanguageDividerInput => ({
  posts,
  echo,
  grouped: !(feed === 'for-you' && personalized === true),
  languageFiltered: false,
  page,
})

export type FeedEmptyKind = 'choose-topics-notice' | 'no-follows' | 'following-empty' | 'none'

/** Which notice or empty state a feed answer calls for, from the backend flags. */
export const feedEmptyState = ({
  feed,
  personalized,
  hasFollows,
  total,
}: {
  feed: FeedKind
  personalized: boolean | undefined
  hasFollows: boolean | undefined
  total: number
}): FeedEmptyKind => {
  if (feed === 'for-you') return personalized === false ? 'choose-topics-notice' : 'none'
  if (hasFollows === false) return 'no-follows'
  if (hasFollows === true && total === 0) return 'following-empty'
  return 'none'
}

export const FEED_ERROR_COPY = 'This list could not load right now.'
export const FEED_RATE_LIMITED_COPY =
  'Too many requests in a short time. Wait a moment, then try again.'

/** The one mapping from a failed feed request to the sentence the page shows, on Home and /blog. */
export const feedErrorCopy = (kind: 'rate-limited' | 'error' | 'signed-out'): string =>
  kind === 'rate-limited' ? FEED_RATE_LIMITED_COPY : FEED_ERROR_COPY

/** The page range the backend accepts. */
export const MAX_FEED_PAGE = 1_000_000
export const clampFeedPage = (page: number): number =>
  Number.isFinite(page) ? Math.min(MAX_FEED_PAGE, Math.max(1, Math.trunc(page))) : 1

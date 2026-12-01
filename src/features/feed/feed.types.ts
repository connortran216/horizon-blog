import type { BlogPostSummariesPage, PublicPostSummaryRecord } from '../../core/types/blog.types'
import type { LanguagePriority } from '../../core/utils/language-priority'

/** The two personal lists; Latest is the public list and has no feed route. */
export type FeedKind = 'for-you' | 'following'

/** `GET /feed/for-you` and `GET /feed/following`, as the backend documents them. */
export interface ApiFeedResponse {
  data?: PublicPostSummaryRecord[]
  page: number
  limit: number
  total: number
  language_priority?: string
  feed: 'for_you' | 'following'
  /** For you only: false when the reader has no visible interests (the list equals Latest). */
  personalized?: boolean
  /** Following only: false when the reader follows nobody. */
  has_follows?: boolean
}

export interface FeedPage extends BlogPostSummariesPage {
  feed: FeedKind
  personalized?: boolean
  hasFollows?: boolean
}

/** What went wrong with a feed request; `signed-out` and `rate-limited` are the ones that read differently. */
export type FeedErrorKind = 'signed-out' | 'rate-limited' | 'error'

export interface FeedRequestOptions {
  page: number
  limit: number
  /** Always one of `both | en | vi`: on a feed, leaving it out means the saved account preference. */
  languagePriority: LanguagePriority
  signal?: AbortSignal
}

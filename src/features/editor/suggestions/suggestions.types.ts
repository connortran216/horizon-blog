/** The 200 body of `POST /posts/{id}/suggestions`, once validated. Model output: text only. */
export interface ApiSuggestions {
  /** 0-5 names, tags that already exist on Horizon first. */
  tags: { name: string; existing: boolean }[]
  /** Plain text of at most 160 characters, or null. */
  description: string | null
}

export type SuggestionsErrorKind =
  | 'unavailable'
  | 'retry'
  | 'empty-post'
  | 'rate-limited'
  | 'forbidden'
  | 'post-missing'
  | 'offline'

export interface SuggestionsErrorState {
  kind: SuggestionsErrorKind
  message: string
  /** Only for `rate-limited`: how long the next request must wait. */
  waitMs?: number
}

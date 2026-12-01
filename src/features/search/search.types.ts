import type { BlogPostSummary, PublicPostSummaryRecord } from '../../core'

/** `GET /search`, exactly as the backend returns it. Every group is always present. */
export interface ApiSearchResponse {
  query: string
  language_priority: string
  posts: { data: PublicPostSummaryRecord[]; total: number }
  authors: {
    id: number
    name: string
    bio?: string
    avatar_url?: string | null
    post_count: number
  }[]
  topics: { id: number; slug: string; name: string; description: string; post_count: number }[]
}

export interface SearchAuthor {
  id: number
  name: string
  avatarUrl?: string
  postCount: number
  href: string
}

export interface SearchTopic {
  slug: string
  name: string
  postCount: number
  href: string
}

/** What the panel renders: only the fields the API returns, with every link already built. */
export interface SiteSearchResult {
  posts: BlogPostSummary[]
  postTotal: number
  authors: SearchAuthor[]
  topics: SearchTopic[]
}

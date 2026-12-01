/**
 * Blog Service types and interfaces
 * Defines the contract for blog business logic operations
 */

import {
  BlogArchiveOptions,
  BlogPost,
  BlogPostSummariesPage,
  BlogPostSummary,
  BlogSearchOptions,
  PublicAuthor,
  PublicPostTag,
  PublicPostRecord,
  PublicPostSummaryRecord,
  OwnerPublicationView,
  TrendingSource,
} from './blog.types'
import type { PublicTopic, PublicTopicDetail } from './topic.types'
import type { LanguagePriority } from '../utils/language-priority'

/**
 * API response format for blog posts (matches backend API)
 */
export type ApiBlogPost = PublicPostRecord

/**
 * API response for list posts endpoint
 */
export interface ApiListPostsResponse {
  data: ApiBlogPost[]
  page: number
  limit: number
  total: number
  language_priority?: string
  sort?: string
}

export type ApiPostSummary = PublicPostSummaryRecord

export interface ApiListPostSummariesResponse {
  data: ApiPostSummary[]
  page: number
  limit: number
  total: number
  /** What the backend applied, echoed back. Absent on older backends. */
  language_priority?: string
  sort?: string
}

export interface ApiRelatedPostItem {
  post: ApiPostSummary
  score: number
}

export interface ApiRelatedPostsResponse {
  data: ApiRelatedPostItem[]
  limit: number
}

export interface ApiTrendingPostsResponse {
  data: ApiPostSummary[]
  limit: number
  source: TrendingSource
}

export interface ApiPublicAuthorProfileResponse {
  data: PublicAuthor
}

/**
 * Blog service interface - defines business logic operations for blogs
 * Follows Interface Segregation Principle by focusing on blog-specific operations
 */
export interface IBlogService {
  // Business logic operations
  generateExcerpt(content: string, maxLength?: number): string
  calculateReadingTime(content: string): number
  formatPostForDisplay(post: ApiBlogPost): BlogPostSummary

  // Data operations (delegated to repositories)
  getPublishedPosts(options?: BlogSearchOptions): Promise<BlogPostSummary[]>
  getPublishedArchivePosts(options: BlogArchiveOptions): Promise<BlogPostSummariesPage>
  getPublishedTagPosts(
    tag: string,
    page?: number,
    limit?: number,
    languagePriority?: LanguagePriority,
  ): Promise<BlogPostSummariesPage>
  /** One topic's detail; a 404 is an `ApiError` with `status` 404. */
  getPublicTopic(slug: string): Promise<PublicTopicDetail>
  /**
   * The visible topics, busiest first. Throws on failure, like `getPopularTags`. `fresh` skips the
   * repository cache (after a topic was hidden).
   */
  getPublicTopics(options?: { fresh?: boolean }): Promise<PublicTopic[]>
  getPublishedTopicPosts(
    slug: string,
    page?: number,
    limit?: number,
    languagePriority?: LanguagePriority,
  ): Promise<BlogPostSummariesPage>
  getPostById(id: string): Promise<BlogPost | null>
  getPublicPostDetail(id: string): Promise<PublicPostRecord>
  getRelatedPosts(
    id: string,
    limit?: number,
    languagePriority?: LanguagePriority,
  ): Promise<BlogPostSummary[]>
  /** The most-read list, or `[]` when the backend answered with anything else. Never throws. */
  getMostReadPosts(limit?: number, options?: { signal?: AbortSignal }): Promise<BlogPostSummary[]>
  getPopularTags(limit?: number): Promise<PublicPostTag[]>
  resolveAuthorIdBySlug(slug: string): Promise<string>
  getPublicAuthorProfile(authorId: string): Promise<PublicAuthor>
  /** Forget the cached owner copy of a post, after a write the cache cannot see (the cover). */
  invalidateCurrentUserPost(postId: string): void
  invalidatePublicAuthorProfile(authorId: string): void
  getPublicAuthorPosts(
    authorId: string,
    page?: number,
    limit?: number,
  ): Promise<BlogPostSummariesPage>
  searchPosts(query: string): Promise<BlogPostSummary[]>
  getCurrentUserPostsPage(
    status: 'draft' | 'published',
    page: number,
    limit: number,
  ): Promise<{ posts: BlogPostSummary[]; page: number; limit: number; total: number }>
  getCurrentUserPublicationPage(
    view: OwnerPublicationView,
    page: number,
    limit: number,
  ): Promise<{ posts: BlogPostSummary[]; page: number; limit: number; total: number }>
  getEditablePostById(id: string, currentUserId: number): Promise<PublicPostRecord>
  createDraft(input: BlogServicePostInput): Promise<BlogPost>
  updateDraft(id: string, input: BlogServicePostInput): Promise<BlogPost>
  publishPost(id: string | null, input: BlogServicePostInput): Promise<BlogPost>
  schedulePost(id: string, scheduledPublishAt: string): Promise<PublicPostRecord>
  cancelPostSchedule(id: string): Promise<PublicPostRecord>
  deletePostOrThrow(id: string): Promise<void>
}

export interface BlogServicePostInput {
  title: string
  content_markdown: string
  content_json?: string
  tag_names?: string[]
}

/**
 * Blog service configuration
 */
export interface BlogServiceConfig {
  defaultExcerptLength: number
  wordsPerMinute: number
}

/**
 * Business logic result wrapper
 */
export interface BlogServiceResult<T> {
  success: boolean
  data?: T
  error?: string
}

/**
 * Blog Repository types and interfaces
 * Defines the contract for blog data access operations
 * Follows Repository Pattern for SOLID principles
 */

import {
  BlogArchiveOptions,
  BlogPost,
  BlogPostSummariesPage,
  BlogPostSummary,
  BlogSearchOptions,
  PublicAuthor,
  PublicPostTag,
  PublicPostsPage,
  PublicPostRecord,
  RelatedPostItem,
  OwnerPublicationView,
  TrendingPosts,
} from './blog.types'
import type { PublicTopic, PublicTopicDetail } from './topic.types'
import type { LanguagePriority } from '../utils/language-priority'

/**
 * Repository result wrapper
 */
export interface RepositoryResult<T> {
  success: boolean
  data?: T
  error?: string
  statusCode?: number
  /** The server's `Retry-After` delay in milliseconds on a failure that sent one (429). */
  retryAfterMs?: number
  metadata?: {
    page?: number
    limit?: number
    total?: number
    hasNext?: boolean
    hasPrev?: boolean
  }
}

/**
 * Blog Repository interface
 * Abstracts data access layer, following Interface Segregation and Dependency Inversion
 */
export interface IBlogRepository {
  // Basic CRUD operations
  getPublishedPosts(options?: BlogSearchOptions): Promise<RepositoryResult<BlogPostSummary[]>>
  getPublishedPostSummaries(
    options: BlogArchiveOptions,
  ): Promise<RepositoryResult<BlogPostSummariesPage>>
  getPublishedPostRecords(options: BlogArchiveOptions): Promise<RepositoryResult<PublicPostsPage>>
  getPostById(id: string): Promise<RepositoryResult<BlogPost>>
  getPublicPostRecordById(id: string): Promise<RepositoryResult<PublicPostRecord>>
  createPost(
    post: Omit<BlogPost, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<RepositoryResult<BlogPost>>
  updatePost(id: string, updates: Partial<BlogPost>): Promise<RepositoryResult<BlogPost>>
  schedulePost(id: string, scheduledPublishAt: string): Promise<RepositoryResult<PublicPostRecord>>
  cancelPostSchedule(id: string): Promise<RepositoryResult<PublicPostRecord>>
  deletePost(id: string): Promise<RepositoryResult<boolean>>

  // User-specific operations
  getUserPosts(
    username: string,
    options?: BlogSearchOptions,
  ): Promise<RepositoryResult<BlogPostSummary[]>>
  getUserDrafts(username: string): Promise<RepositoryResult<BlogPostSummary[]>>
  getCurrentUserPosts(
    status?: 'draft' | 'published',
    page?: number,
    limit?: number,
  ): Promise<RepositoryResult<BlogPostSummary[]>>
  getCurrentUserPublicationPosts(
    view: OwnerPublicationView,
    page?: number,
    limit?: number,
  ): Promise<RepositoryResult<BlogPostSummary[]>>
  getCurrentUserPostById(id: string): Promise<RepositoryResult<PublicPostRecord>>
  getPublicAuthorProfile(authorId: string): Promise<RepositoryResult<PublicAuthor>>
  invalidateCurrentUserPost(postId: string): void
  invalidatePublicAuthorProfile(authorId: string): void
  getPublicAuthorPosts(
    authorId: string,
    page?: number,
    limit?: number,
  ): Promise<RepositoryResult<BlogPostSummariesPage>>

  // Search operations
  searchPosts(
    query: string,
    options?: BlogSearchOptions,
  ): Promise<RepositoryResult<BlogPostSummary[]>>
  searchPostRecords(options: BlogArchiveOptions): Promise<RepositoryResult<PublicPostsPage>>
  getPopularTags(limit?: number): Promise<RepositoryResult<PublicPostTag[]>>
  getPublicTopic(slug: string): Promise<RepositoryResult<PublicTopicDetail>>
  getPublicTopics(options?: { fresh?: boolean }): Promise<RepositoryResult<PublicTopic[]>>
  getRelatedPosts(
    postId: string,
    limit?: number,
    languagePriority?: LanguagePriority,
  ): Promise<RepositoryResult<RelatedPostItem[]>>
  getTrendingPosts(
    limit?: number,
    options?: { signal?: AbortSignal },
  ): Promise<RepositoryResult<TrendingPosts>>

  // Utility operations
  clearCache(): Promise<void>
  getCacheStatus(): { hasData: boolean; lastUpdated?: Date }
}

/**
 * Cache configuration
 */
export interface RepositoryCacheConfig {
  enabled: boolean
  ttl: number // Time to live in milliseconds
  maxSize: number // Maximum number of items to cache
}

/**
 * Repository configuration
 */
export interface RepositoryConfig {
  cache?: Partial<RepositoryCacheConfig>
  retryAttempts?: number
  retryDelay?: number
}

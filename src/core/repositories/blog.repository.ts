/**
 * API Blog Repository - Implementation of IBlogRepository
 * Handles all data access operations for blog posts
 * Follows Repository Pattern for SOLID principles
 */

import {
  IBlogRepository,
  RepositoryResult,
  RepositoryConfig,
  RepositoryCacheConfig,
} from '../types/blog-repository.types'
import {
  BlogPost,
  BlogArchiveOptions,
  BlogPostSummariesPage,
  BlogPostSummary,
  BlogSearchOptions,
  PublicAuthor,
  PublicPostTag,
  PublicPostsPage,
  PublicPostRecord,
  RelatedPostItem,
  TrendingPosts,
  OwnerPublicationView,
} from '../types/blog.types'
import {
  ApiBlogPost,
  ApiListPostSummariesResponse,
  ApiListPostsResponse,
  ApiPublicAuthorProfileResponse,
  ApiRelatedPostsResponse,
  ApiTrendingPostsResponse,
} from '../types/blog-service.types'
import { ApiError, ApiTimeoutError, apiService } from '../services/api.service'
import { ApiRequestOptions } from '../types/auth.types'
import type { PublicTopic, PublicTopicAuthor, PublicTopicDetail } from '../types/topic.types'
import { isTopicSlug, toTopicApiPath } from '../utils/public-topic-path.mjs'
import { languagePriorityParam, parseLanguagePriority } from '../utils/language-priority'
import type { LanguagePriority } from '../utils/language-priority'
import {
  extractFirstImageFromMarkdown,
  mapApiPostSummaryToBlogSummary,
  mapApiPostToSummary,
} from '../utils/blog-mapping.utils'

/**
 * Default configuration for blog repository
 */
const DEFAULT_CACHE_CONFIG: RepositoryCacheConfig = {
  enabled: true,
  ttl: 5 * 60 * 1000, // 5 minutes
  maxSize: 100,
}

const DEFAULT_CONFIG: RepositoryConfig = {
  cache: DEFAULT_CACHE_CONFIG,
  retryAttempts: 3,
  retryDelay: 1000,
}

const PUBLIC_OPTIONAL_AUTH: ApiRequestOptions = {
  authMode: 'optional',
  allowGuestFallback: true,
}

/**
 * Budget for the WHOLE most-read request: connect, headers and the body read
 * together, measured from the moment the call starts. Past this the request is
 * aborted and the block is simply absent for that page view: it is a nicety,
 * and a slow answer must never be allowed to appear late. (ApiService's own
 * deadline stops at the headers, so `getTrendingPosts` also passes a signal
 * that stays armed until the body has been read.)
 *
 * The block is inserted without reserved space, so it shifts the content below
 * the Signature when it lands. That shift is accepted by design.
 */
const TRENDING_TIMEOUT_MS = 3000

/** `language_priority` only for `en`/`vi`: default requests stay byte-identical to before. */
const languagePriorityQuery = (priority: LanguagePriority | undefined) => {
  const param = languagePriorityParam(priority)
  return param ? { language_priority: param } : {}
}

/**
 * The filter parameters of a list request, built so that an empty or unknown value can never be
 * sent: the backend reads an empty `topic=`, `language=` or `sort=` as "no filter" and answers 400
 * to an unknown language or sort. A value that is not allowed throws instead of being sent.
 * `sort=latest` is the default and is omitted; search has no `sort` at all.
 */
const archiveFilterQuery = (options: BlogArchiveOptions, { withSort }: { withSort: boolean }) => {
  if (options.topic !== undefined && !isTopicSlug(options.topic)) {
    throw new RangeError('Topic slug is not a valid slug')
  }
  if (options.language !== undefined && options.language !== 'en' && options.language !== 'vi') {
    throw new RangeError('Language is not a supported language')
  }
  if (options.sort !== undefined && options.sort !== 'latest' && options.sort !== 'most_read') {
    throw new RangeError('Sort is not a supported sort')
  }

  return {
    ...(options.topic ? { topic: options.topic } : {}),
    ...(options.language ? { language: options.language } : {}),
    ...(withSort && options.sort === 'most_read' ? { sort: options.sort } : {}),
    ...languagePriorityQuery(options.languagePriority),
  }
}

/**
 * API Blog Repository Implementation
 * Provides data access layer with caching, retry logic, and error handling
 */
export class ApiBlogRepository implements IBlogRepository {
  private cache: Map<string, { data: unknown; timestamp: number }> = new Map()
  private config: RepositoryConfig
  private lastUpdate: Date = new Date()

  constructor(config: RepositoryConfig = {}) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      cache: { ...DEFAULT_CACHE_CONFIG, ...config.cache },
    }
  }

  /**
   * Generate cache key for operations
   */
  private generateCacheKey(operation: string, params?: unknown): string {
    return `${operation}_${JSON.stringify(params || {})}`
  }

  /**
   * Get data from cache if valid
   */
  private getFromCache(key: string): unknown | null {
    const cached = this.cache.get(key)
    if (!cached) return null

    const isExpired = Date.now() - cached.timestamp > (this.config.cache?.ttl || 0)
    if (isExpired) {
      this.cache.delete(key)
      return null
    }

    return cached.data
  }

  /**
   * Set data in cache
   */
  private setCache(key: string, data: unknown): void {
    if (!this.config.cache?.enabled) return

    // Evict oldest entries if cache is full
    if (this.cache.size >= (this.config.cache.maxSize || 100)) {
      const firstKey = this.cache.keys().next().value
      if (firstKey) this.cache.delete(firstKey)
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
    })
  }

  /**
   * Remove specific cache entry
   */
  private removeFromCache(key: string): void {
    this.cache.delete(key)
  }

  private getStatusCode(error: unknown): number | undefined {
    return error instanceof ApiError ? error.status : undefined
  }

  /**
   * Clear all related caches
   */
  private clearRelatedCaches(): void {
    // Clear all caches since data has changed
    this.cache.clear()
  }

  /**
   * Normalize public API posts so consumer code can rely on stable optional fields.
   */
  private normalizePublicPost(post: ApiBlogPost): ApiBlogPost {
    return {
      ...post,
      owner: post.owner
        ? {
            ...post.owner,
            avatar_url: post.owner.avatar_url || undefined,
          }
        : undefined,
      user: post.user
        ? {
            ...post.user,
            avatar_url: post.user.avatar_url || undefined,
          }
        : undefined,
      tags: post.tags ? [...post.tags] : [],
    }
  }

  private normalizePublicAuthorProfile(profile: PublicAuthor): PublicAuthor {
    return {
      ...profile,
      bio: profile.bio || undefined,
      avatar_url: profile.avatar_url || undefined,
      follower_count: isFollowerCount(profile.follower_count) ? profile.follower_count : undefined,
    }
  }

  private normalizePublicPostsPage(response: ApiListPostsResponse): PublicPostsPage {
    return {
      posts: response.data.map((post) => this.normalizePublicPost(post)),
      page: response.page,
      limit: response.limit,
      total: response.total,
    }
  }

  private normalizePostSummariesPage(
    response: ApiListPostSummariesResponse,
  ): BlogPostSummariesPage {
    return {
      posts: response.data.map(mapApiPostSummaryToBlogSummary),
      page: response.page,
      limit: response.limit,
      total: response.total,
      // The echo is what the backend APPLIED. It stays absent (undefined) when the response has none.
      ...(response.language_priority !== undefined
        ? { languagePriority: parseLanguagePriority(response.language_priority) }
        : {}),
      ...(response.sort === 'latest' || response.sort === 'most_read'
        ? { sort: response.sort }
        : {}),
    }
  }

  private cacheCurrentUserPostRecords(posts: ApiBlogPost[]): void {
    posts.forEach((post) => {
      this.setCache(`current-user-post_${post.id}`, this.normalizePublicPost(post))
    })
  }

  /**
   * Transform API post for display (summary view)
   */
  private transformPostForDisplay(post: ApiBlogPost): BlogPostSummary {
    const normalizedPost = this.normalizePublicPost(post)
    return mapApiPostToSummary(normalizedPost)
  }

  /**
   * Transform full blog post
   */
  private transformFullPost(post: BlogPost): BlogPost {
    const extractedImage = extractFirstImageFromMarkdown(post.content_markdown)

    return {
      ...post,
      featuredImage: extractedImage || post.featuredImage,
    }
  }

  /**
   * Transform business object to API format
   */
  private transformToApiPost(post: unknown): unknown {
    // For now, return as-is since the API accepts the same format
    return post
  }

  /**
   * Get published blog posts with optional filtering
   */
  async getPublishedPosts(
    options?: BlogSearchOptions,
  ): Promise<RepositoryResult<BlogPostSummary[]>> {
    try {
      const cacheKey = this.generateCacheKey('published-summaries', options)

      // Check cache first
      const cached = this.getFromCache(cacheKey) as BlogPostSummary[] | null
      if (cached) {
        return { success: true, data: cached }
      }

      const params: Record<string, unknown> = {
        status: 'published',
        ...options,
      }

      const response = await apiService.get<ApiListPostSummariesResponse>(
        '/posts/summaries',
        params,
        PUBLIC_OPTIONAL_AUTH,
      )

      const posts = response.data.map(mapApiPostSummaryToBlogSummary)

      // Cache the result
      this.setCache(cacheKey, posts)

      this.lastUpdate = new Date()

      return {
        success: true,
        data: posts,
        metadata: {
          page: response.page,
          limit: response.limit,
          total: response.total,
          hasNext: response.page * response.limit < response.total,
          hasPrev: response.page > 1,
        },
      }
    } catch (error: unknown) {
      console.error('Failed to fetch published posts:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch published posts',
      }
    }
  }

  async getPublishedPostSummaries(
    options: BlogArchiveOptions,
  ): Promise<RepositoryResult<BlogPostSummariesPage>> {
    try {
      // An empty `topic=` means "no filter" to the backend and returns everything.
      const filterQuery = archiveFilterQuery(options, { withSort: true })
      const cacheKey = this.generateCacheKey('published-summary-page', options)
      const cached = this.getFromCache(cacheKey) as BlogPostSummariesPage | null
      if (cached) {
        return {
          success: true,
          data: cached,
          metadata: {
            page: cached.page,
            limit: cached.limit,
            total: cached.total,
            hasNext: cached.page * cached.limit < cached.total,
            hasPrev: cached.page > 1,
          },
        }
      }

      const response = await apiService.get<ApiListPostSummariesResponse>(
        '/posts/summaries',
        {
          page: options.page,
          limit: options.limit,
          status: 'published',
          ...(options.userId !== undefined ? { user_id: options.userId } : {}),
          ...(options.tags?.length ? { tags: options.tags.join(',') } : {}),
          ...filterQuery,
        },
        PUBLIC_OPTIONAL_AUTH,
      )
      const summariesPage = this.normalizePostSummariesPage(response)
      this.setCache(cacheKey, summariesPage)
      this.lastUpdate = new Date()

      return {
        success: true,
        data: summariesPage,
        metadata: {
          page: summariesPage.page,
          limit: summariesPage.limit,
          total: summariesPage.total,
          hasNext: summariesPage.page * summariesPage.limit < summariesPage.total,
          hasPrev: summariesPage.page > 1,
        },
      }
    } catch (error: unknown) {
      console.error('Failed to fetch published post summaries:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch published post summaries',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async getPublishedPostRecords(
    options: BlogArchiveOptions,
  ): Promise<RepositoryResult<PublicPostsPage>> {
    try {
      const cacheKey = this.generateCacheKey('published-records', options)
      const cached = this.getFromCache(cacheKey) as PublicPostsPage | null

      if (cached) {
        return {
          success: true,
          data: cached,
          metadata: {
            page: cached.page,
            limit: cached.limit,
            total: cached.total,
            hasNext: cached.page * cached.limit < cached.total,
            hasPrev: cached.page > 1,
          },
        }
      }

      const response = await apiService.get<ApiListPostsResponse>(
        '/posts',
        {
          page: options.page,
          limit: options.limit,
          status: 'published',
        },
        PUBLIC_OPTIONAL_AUTH,
      )
      const postsPage = this.normalizePublicPostsPage(response)

      this.setCache(cacheKey, postsPage)
      this.lastUpdate = new Date()

      return {
        success: true,
        data: postsPage,
        metadata: {
          page: postsPage.page,
          limit: postsPage.limit,
          total: postsPage.total,
          hasNext: postsPage.page * postsPage.limit < postsPage.total,
          hasPrev: postsPage.page > 1,
        },
      }
    } catch (error: unknown) {
      console.error('Failed to fetch published post records:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch published posts',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * Get blog post by ID
   */
  async getPostById(id: string): Promise<RepositoryResult<BlogPost>> {
    try {
      const cacheKey = `post_${id}`

      // Check cache first
      const cached = this.getFromCache(cacheKey) as BlogPost | null
      if (cached) {
        return { success: true, data: cached }
      }

      const response = await apiService.get<{ data: BlogPost }>(
        `/posts/${id}`,
        undefined,
        PUBLIC_OPTIONAL_AUTH,
      )

      // Transform API data if needed
      const post = this.transformFullPost(response.data)

      // Cache the result
      this.setCache(cacheKey, post)

      this.lastUpdate = new Date()

      return { success: true, data: post }
    } catch (error: unknown) {
      console.error(`Failed to fetch post ${id}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch blog post',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async getPublicPostRecordById(id: string): Promise<RepositoryResult<PublicPostRecord>> {
    try {
      const cacheKey = `public-post-record_${id}`
      const cached = this.getFromCache(cacheKey) as PublicPostRecord | null

      if (cached) {
        return { success: true, data: cached }
      }

      const response = await apiService.get<{ data: ApiBlogPost }>(
        `/posts/${id}`,
        undefined,
        PUBLIC_OPTIONAL_AUTH,
      )
      const post = this.normalizePublicPost(response.data)

      this.setCache(cacheKey, post)
      this.lastUpdate = new Date()

      return { success: true, data: post }
    } catch (error: unknown) {
      console.error(`Failed to fetch public post record ${id}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch blog post',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async getRelatedPosts(
    postId: string,
    limit: number = 3,
    languagePriority?: LanguagePriority,
  ): Promise<RepositoryResult<RelatedPostItem[]>> {
    try {
      const priorityQuery = languagePriorityQuery(languagePriority)
      const cacheKey = this.generateCacheKey('related-posts', { postId, limit, ...priorityQuery })
      const cached = this.getFromCache(cacheKey) as RelatedPostItem[] | null

      if (cached) {
        return { success: true, data: cached }
      }

      const response = await apiService.get<ApiRelatedPostsResponse>(
        `/posts/${postId}/related`,
        { limit, ...priorityQuery },
        PUBLIC_OPTIONAL_AUTH,
      )
      const items = response.data.map((item) => ({
        post: mapApiPostSummaryToBlogSummary(item.post),
        score: item.score,
      }))

      this.setCache(cacheKey, items)
      this.lastUpdate = new Date()

      return { success: true, data: items }
    } catch (error: unknown) {
      console.error(`Failed to fetch related posts for ${postId}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch related posts',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async getTrendingPosts(
    limit: number = 6,
    options: { signal?: AbortSignal } = {},
  ): Promise<RepositoryResult<TrendingPosts>> {
    const budget = new AbortController()
    const timer = setTimeout(() => {
      budget.abort(
        new DOMException(`Request timed out after ${TRENDING_TIMEOUT_MS}ms`, 'TimeoutError'),
      )
    }, TRENDING_TIMEOUT_MS)
    const signal = options.signal ? AbortSignal.any([budget.signal, options.signal]) : budget.signal

    try {
      const cacheKey = this.generateCacheKey('trending', { limit })
      const cached = this.getFromCache(cacheKey) as TrendingPosts | null

      if (cached) {
        return { success: true, data: cached }
      }

      const response = await apiService.get<ApiTrendingPostsResponse>(
        '/posts/trending',
        { limit },
        { ...PUBLIC_OPTIONAL_AUTH, timeoutMs: TRENDING_TIMEOUT_MS, signal },
      )

      if (response.source !== 'most_read' && response.source !== 'latest') {
        throw new Error('Unexpected trending source')
      }

      // Order is the ranking; nothing here may sort, de-duplicate or add a count.
      const trending: TrendingPosts = {
        posts: response.data.map(mapApiPostSummaryToBlogSummary),
        source: response.source,
      }

      this.setCache(cacheKey, trending)
      this.lastUpdate = new Date()

      return { success: true, data: trending }
    } catch (error: unknown) {
      // Expected, per-visit outcomes stay quiet: a slow or cancelled request,
      // and a 404 while the endpoint is not deployed yet.
      const expected =
        signal.aborted ||
        error instanceof ApiTimeoutError ||
        (error instanceof DOMException &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')) ||
        (error instanceof ApiError && error.status === 404)
      if (!expected) {
        console.error('Failed to fetch trending posts:', error)
      }
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch trending posts',
        statusCode: this.getStatusCode(error),
      }
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Create new blog post
   */
  async createPost(
    post: Omit<BlogPost, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<RepositoryResult<BlogPost>> {
    try {
      // Transform business object to API format
      const apiPost = this.transformToApiPost(post)

      const response = await apiService.post<{ data: BlogPost }>('/posts', apiPost)

      // Clear relevant caches
      this.clearRelatedCaches()

      return { success: true, data: response.data }
    } catch (error: unknown) {
      console.error('Failed to create post:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create blog post',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * Update existing blog post
   */
  async updatePost(id: string, updates: Partial<BlogPost>): Promise<RepositoryResult<BlogPost>> {
    try {
      // Transform updates to API format
      const apiUpdates = this.transformToApiPost(updates)

      const response = await apiService.put<{ data: BlogPost }>(`/posts/${id}`, apiUpdates)

      // Clear relevant caches
      this.clearRelatedCaches()
      this.removeFromCache(`post_${id}`)

      return { success: true, data: response.data }
    } catch (error: unknown) {
      console.error(`Failed to update post ${id}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update blog post',
        statusCode: this.getStatusCode(error),
        ...(error instanceof ApiError && error.retryAfterMs !== undefined
          ? { retryAfterMs: error.retryAfterMs }
          : {}),
      }
    }
  }

  async schedulePost(
    id: string,
    scheduledPublishAt: string,
  ): Promise<RepositoryResult<PublicPostRecord>> {
    try {
      const response = await apiService.put<{ data: PublicPostRecord }>(`/posts/${id}/schedule`, {
        scheduled_publish_at: scheduledPublishAt,
      })
      this.clearRelatedCaches()
      this.removeFromCache(`post_${id}`)
      return { success: true, data: response.data }
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to schedule blog',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async cancelPostSchedule(id: string): Promise<RepositoryResult<PublicPostRecord>> {
    try {
      const response = await apiService.delete<{ data: PublicPostRecord }>(`/posts/${id}/schedule`)
      this.clearRelatedCaches()
      this.removeFromCache(`post_${id}`)
      return { success: true, data: response.data }
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to remove schedule',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * Delete blog post
   */
  async deletePost(id: string): Promise<RepositoryResult<boolean>> {
    try {
      await apiService.delete<{ message: string }>(`/posts/${id}`)

      // Clear relevant caches
      this.clearRelatedCaches()
      this.removeFromCache(`post_${id}`)

      return { success: true, data: true }
    } catch (error: unknown) {
      console.error(`Failed to delete post ${id}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete blog post',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * Get blog posts by a specific user
   */
  async getUserPosts(
    username: string,
    options?: BlogSearchOptions,
  ): Promise<RepositoryResult<BlogPostSummary[]>> {
    try {
      const cacheKey = this.generateCacheKey('user', { ...options, author: username })

      // Check cache first
      const cached = this.getFromCache(cacheKey) as BlogPostSummary[] | null
      if (cached) {
        return { success: true, data: cached }
      }

      const params: Record<string, unknown> = { author: username, ...options }
      const response = await apiService.get<ApiListPostsResponse>(
        '/posts',
        params,
        PUBLIC_OPTIONAL_AUTH,
      )

      const posts = response.data.map((post) => this.transformPostForDisplay(post))

      // Cache the result
      this.setCache(cacheKey, posts)

      return { success: true, data: posts }
    } catch (error: unknown) {
      console.error(`Failed to fetch user posts for ${username}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to retrieve user blog posts',
      }
    }
  }

  /**
   * Get draft posts by a specific user
   */
  async getUserDrafts(username: string): Promise<RepositoryResult<BlogPostSummary[]>> {
    return this.getUserPosts(username, { status: 'draft' })
  }

  /**
   * Get current authenticated user's posts
   */
  async getCurrentUserPosts(
    status?: 'draft' | 'published',
    page: number = 1,
    limit: number = 10,
  ): Promise<RepositoryResult<BlogPostSummary[]>> {
    const params: Record<string, unknown> = { page, limit }
    if (status) params.status = status
    return this.getCurrentUserPostsForQuery({ status }, params, page, limit)
  }

  async getCurrentUserPublicationPosts(
    view: OwnerPublicationView,
    page: number = 1,
    limit: number = 10,
  ): Promise<RepositoryResult<BlogPostSummary[]>> {
    const params: Record<string, unknown> = { page, limit }
    if (view === 'published') params.status = 'published'
    if (view === 'scheduled') params.schedule = 'scheduled'
    if (view === 'draft') params.schedule = 'unscheduled'
    return this.getCurrentUserPostsForQuery({ view }, params, page, limit)
  }

  private async getCurrentUserPostsForQuery(
    projection: Record<string, unknown>,
    params: Record<string, unknown>,
    page: number,
    limit: number,
  ): Promise<RepositoryResult<BlogPostSummary[]>> {
    try {
      const cacheKey = this.generateCacheKey('current-user', { ...projection, page, limit })

      // Check cache first
      const cached = this.getFromCache(cacheKey) as BlogPostSummary[] | null
      if (cached) {
        // For cached data, we need to assume the metadata or re-call
        // For simplicity, we'll re-call the API if we need metadata
        // This could be improved by caching metadata separately
      }

      const response = await apiService.get<ApiListPostsResponse>('/users/me/posts', params)
      this.cacheCurrentUserPostRecords(response.data)

      const posts = response.data.map((post) => this.transformPostForDisplay(post))

      // Cache the result
      this.setCache(cacheKey, posts)

      this.lastUpdate = new Date()

      return {
        success: true,
        data: posts,
        metadata: {
          page: response.page,
          limit: response.limit,
          total: response.total,
          hasNext: response.page * response.limit < response.total,
          hasPrev: response.page > 1,
        },
      }
    } catch (error: unknown) {
      console.error('Failed to fetch current user posts:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to retrieve current user posts',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async getCurrentUserPostById(id: string): Promise<RepositoryResult<PublicPostRecord>> {
    try {
      const cacheKey = `current-user-post_${id}`
      const cached = this.getFromCache(cacheKey) as PublicPostRecord | null
      if (cached) {
        return { success: true, data: cached }
      }

      const pageSize = 50

      for (const status of ['draft', 'published'] as const) {
        let page = 1
        let hasNext = true

        while (hasNext) {
          const response = await apiService.get<ApiListPostsResponse>('/users/me/posts', {
            status,
            page,
            limit: pageSize,
          })

          this.cacheCurrentUserPostRecords(response.data)

          const foundPost = response.data.find((post) => String(post.id) === id)
          if (foundPost) {
            const normalizedPost = this.normalizePublicPost(foundPost)
            this.setCache(cacheKey, normalizedPost)

            return {
              success: true,
              data: normalizedPost,
            }
          }

          hasNext = response.page * response.limit < response.total
          page += 1
        }
      }

      return {
        success: false,
        error: 'Post not found',
        statusCode: 404,
      }
    } catch (error: unknown) {
      console.error(`Failed to fetch current user post ${id}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to retrieve current user post',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * Drop the cached public profile of one author so the next read refetches it (a follow or
   * unfollow changes its follower count).
   */
  invalidateCurrentUserPost(postId: string): void {
    this.removeFromCache(`current-user-post_${postId}`)
  }

  invalidatePublicAuthorProfile(authorId: string): void {
    this.removeFromCache(this.generateCacheKey('public-author-profile', { authorId }))
  }

  /**
   * Get public author profile data for the author page header.
   */
  async getPublicAuthorProfile(authorId: string): Promise<RepositoryResult<PublicAuthor>> {
    try {
      const cacheKey = this.generateCacheKey('public-author-profile', { authorId })
      const cached = this.getFromCache(cacheKey) as PublicAuthor | null

      if (cached) {
        return {
          success: true,
          data: cached,
        }
      }

      const response = await apiService.get<ApiPublicAuthorProfileResponse>(
        `/users/${authorId}/public-profile`,
        undefined,
        PUBLIC_OPTIONAL_AUTH,
      )
      const profile = this.normalizePublicAuthorProfile(response.data)

      this.setCache(cacheKey, profile)
      this.lastUpdate = new Date()

      return {
        success: true,
        data: profile,
      }
    } catch (error: unknown) {
      console.error(`Failed to fetch public profile for author ${authorId}:`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to retrieve public author profile',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * Get paginated published post summaries for a specific author.
   */
  async getPublicAuthorPosts(
    authorId: string,
    page: number = 1,
    limit: number = 6,
  ): Promise<RepositoryResult<BlogPostSummariesPage>> {
    return this.getPublishedPostSummaries({ userId: authorId, page, limit })
  }

  /**
   * Search blog posts by query
   */
  async searchPosts(
    query: string,
    options?: BlogSearchOptions,
  ): Promise<RepositoryResult<BlogPostSummary[]>> {
    try {
      const cacheKey = this.generateCacheKey('search', { query, ...options })

      // Check cache first
      const cached = this.getFromCache(cacheKey) as BlogPostSummary[] | null
      if (cached) {
        return { success: true, data: cached }
      }

      const params: Record<string, unknown> = { q: query, ...options }
      const response = await apiService.get<ApiListPostsResponse>(
        '/search/posts',
        params,
        PUBLIC_OPTIONAL_AUTH,
      )

      const posts = response.data.map((post) => this.transformPostForDisplay(post))

      // Cache the result
      this.setCache(cacheKey, posts)

      return {
        success: true,
        data: posts,
        metadata: {
          page: response.page,
          limit: response.limit,
          total: response.total,
          hasNext: response.page * response.limit < response.total,
          hasPrev: response.page > 1,
        },
      }
    } catch (error: unknown) {
      console.error(`Failed to search posts with query "${query}":`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to search blog posts',
      }
    }
  }

  async searchPostRecords(options: BlogArchiveOptions): Promise<RepositoryResult<PublicPostsPage>> {
    try {
      // Search has no `sort`: most-read cannot combine with a keyword or tag search.
      const filterQuery = archiveFilterQuery(options, { withSort: false })
      const cacheKey = this.generateCacheKey('search-records', options)
      const cached = this.getFromCache(cacheKey) as PublicPostsPage | null

      if (cached) {
        return {
          success: true,
          data: cached,
          metadata: {
            page: cached.page,
            limit: cached.limit,
            total: cached.total,
            hasNext: cached.page * cached.limit < cached.total,
            hasPrev: cached.page > 1,
          },
        }
      }

      const response = await apiService.get<ApiListPostsResponse>(
        '/search/posts',
        {
          q: options.q || undefined,
          tags: options.tags?.join(',') || undefined,
          page: options.page,
          limit: options.limit,
          ...filterQuery,
        },
        PUBLIC_OPTIONAL_AUTH,
      )
      const postsPage = this.normalizePublicPostsPage(response)

      this.setCache(cacheKey, postsPage)
      this.lastUpdate = new Date()

      return {
        success: true,
        data: postsPage,
        metadata: {
          page: postsPage.page,
          limit: postsPage.limit,
          total: postsPage.total,
          hasNext: postsPage.page * postsPage.limit < postsPage.total,
          hasPrev: postsPage.page > 1,
        },
      }
    } catch (error: unknown) {
      console.error('Failed to search public post records:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to search blog posts',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  async getPopularTags(limit: number = 8): Promise<RepositoryResult<PublicPostTag[]>> {
    try {
      const cacheKey = this.generateCacheKey('popular-tags', { limit })
      const cached = this.getFromCache(cacheKey) as PublicPostTag[] | null

      if (cached) {
        return { success: true, data: cached }
      }

      const response = await apiService.get<{ data: PublicPostTag[]; total: number }>(
        '/tags/popular',
        { limit },
        PUBLIC_OPTIONAL_AUTH,
      )

      this.setCache(cacheKey, response.data)
      this.lastUpdate = new Date()

      return { success: true, data: response.data }
    } catch (error: unknown) {
      console.error('Failed to fetch popular tags:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch popular tags',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * The visible topics (`GET /topics`), busiest first. Cached like the popular tags;
   * an item with a bad slug, name, id or count is dropped. The two topic routes share
   * a small rate limit, so one request serves every reader of this repository. The
   * caller logs a failure; the row it feeds simply stays absent.
   */
  async getPublicTopics(options?: { fresh?: boolean }): Promise<RepositoryResult<PublicTopic[]>> {
    try {
      const cacheKey = this.generateCacheKey('public-topics')
      const cached = options?.fresh ? null : (this.getFromCache(cacheKey) as PublicTopic[] | null)

      if (cached) {
        return { success: true, data: cached }
      }

      const response = await apiService.get<{ data?: unknown }>(
        '/topics',
        undefined,
        PUBLIC_OPTIONAL_AUTH,
      )
      const topics = (Array.isArray(response?.data) ? response.data : [])
        .map(mapPublicTopic)
        .filter((topic): topic is PublicTopic => topic !== null)

      this.setCache(cacheKey, topics)
      this.lastUpdate = new Date()

      return { success: true, data: topics }
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch topics',
        statusCode: this.getStatusCode(error),
      }
    }
  }

  /**
   * One topic by slug (`GET /topics/{slug}`), hidden topics included. An answer for
   * another slug is treated as unknown, so the page never shows another topic.
   */
  async getPublicTopic(slug: string): Promise<RepositoryResult<PublicTopicDetail>> {
    try {
      const response = await apiService.get<{ data?: Record<string, unknown> }>(
        toTopicApiPath(slug),
        undefined,
        PUBLIC_OPTIONAL_AUTH,
      )
      const topic = mapPublicTopicDetail(response?.data)
      if (!topic || topic.slug !== slug) {
        return { success: false, error: 'Topic not found', statusCode: 404 }
      }

      return { success: true, data: topic }
    } catch (error: unknown) {
      const statusCode = this.getStatusCode(error)
      // An unknown topic is an ordinary answer, not a failure worth a log line; the
      // caller shows it. Any other failure is logged here, once, and the hook does not
      // repeat it.
      if (statusCode !== 404) console.error(`Failed to fetch topic "${slug}":`, error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch topic',
        statusCode,
      }
    }
  }

  /**
   * Clear all caches
   */
  async clearCache(): Promise<void> {
    this.cache.clear()
  }

  /**
   * Get cache status
   */
  getCacheStatus(): { hasData: boolean; lastUpdated?: Date } {
    return {
      hasData: this.cache.size > 0,
      lastUpdated: this.lastUpdate,
    }
  }
}

// Export singleton instance
export const blogRepository = new ApiBlogRepository()

const isFollowerCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

const mapTopicAuthor = (value: unknown): PublicTopicAuthor | null => {
  if (typeof value !== 'object' || value === null) return null
  const {
    id,
    name,
    avatar_url: avatarUrl,
    post_count: postCount,
  } = value as Record<string, unknown>
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null
  if (typeof name !== 'string' || !name.trim()) return null
  if (!isCount(postCount)) return null

  return {
    id,
    name,
    ...(typeof avatarUrl === 'string' && avatarUrl ? { avatarUrl } : {}),
    postCount,
  }
}

/** A topic of the list, or null when it is not a usable one. */
const mapPublicTopic = (value: unknown): PublicTopic | null => {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  const { id, slug, name, post_count: postCount } = record
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null
  if (!isTopicSlug(slug)) return null
  if (typeof name !== 'string' || !name.trim()) return null
  if (!isCount(postCount)) return null

  return {
    id,
    slug,
    name,
    description: typeof record.description === 'string' ? record.description : '',
    postCount,
  }
}

/** The topic detail the API sent, or null when it is not a usable topic. */
const mapPublicTopicDetail = (value: unknown): PublicTopicDetail | null => {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  const { id, slug, name } = record
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null
  if (!isTopicSlug(slug)) return null
  if (typeof name !== 'string' || !name.trim()) return null

  const authors = Array.isArray(record.top_authors) ? record.top_authors : []

  return {
    id,
    slug,
    name,
    description: typeof record.description === 'string' ? record.description : '',
    postCount: isCount(record.post_count) ? record.post_count : 0,
    hidden: record.hidden === true,
    topAuthors: authors
      .map(mapTopicAuthor)
      .filter((author): author is PublicTopicAuthor => author !== null)
      .slice(0, 5),
  }
}

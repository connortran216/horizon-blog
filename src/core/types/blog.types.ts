import { BaseEntity, Author } from './common.types'
import type { LanguagePriority } from '../utils/language-priority'

/**
 * Blog-specific types and interfaces
 */

// Blog status enumeration
export type BlogStatus = 'draft' | 'published' | 'archived'

export type OwnerPublicationView = 'published' | 'scheduled' | 'draft'

// Blog content block types for rich text editor
export type BlockType =
  | 'paragraph'
  | 'heading-one'
  | 'heading-two'
  | 'heading-three'
  | 'blockquote'
  | 'bulleted-list'
  | 'numbered-list'

// Lexical editor node structure
export interface LexicalNode {
  type: string
  text?: string
  children?: LexicalNode[]
  detail?: number
  format?: number
  mode?: string
  style?: string
  version?: number
  direction?: string
  indent?: number
}

// Lexical editor root structure
export interface LexicalRoot {
  children: LexicalNode[]
  direction: string
  format: string
  indent: number
  type: 'root'
  version: number
}

// Complete Lexical editor state
export interface LexicalEditorState {
  root: LexicalRoot
}

// Blog metadata interface
export interface BlogMetadata {
  title: string
  subtitle?: string
  excerpt?: string
  tags?: string[]
  featuredImage?: string
  readingTime?: number
  status: BlogStatus
}

// Blog content interface
export interface BlogContent {
  content_markdown: string
  content_json: string
}

export interface PublicPostOwner {
  id?: number
  name: string
  avatar_url?: string | null
}

export interface PublicPostTag {
  id: number
  name: string
  usage_count?: number
}

export interface PublicPostSeriesRecord {
  id: number
  slug: string
  title: string
  position: number
  total: number
}

export interface PostTopicRef {
  id: number
  slug: string
  name: string
}

export type PostLanguage = 'en' | 'vi'

/** How the archive is ordered: newest first, or by reads. */
export type ArchiveSort = 'latest' | 'most_read'

export interface PublicPostRecord {
  id: number
  title: string
  content_markdown: string
  content_json: string
  status: string
  user_id: number
  created_at: string
  updated_at: string
  published_at?: string | null
  scheduled_publish_at?: string | null
  owner?: PublicPostOwner
  user?: {
    name: string
    email?: string
    avatar_url?: string | null
  }
  tags?: PublicPostTag[]
  /** Null while classification is pending or failed, or when the API omits it. */
  topic?: PostTopicRef | null
  language?: PostLanguage | null
  /** The media chosen as the cover; null or absent while the first image applies. */
  cover_media_id?: number | null
  /** Where an imported post first appeared. Writer-supplied: read it through `originalSourceFrom`. */
  original_url?: string | null
}

export interface PublicPostSummaryRecord {
  id: number
  user_id: number
  title: string
  excerpt: string
  reading_time: number
  cover_image?: string | null
  status: 'published'
  owner: PublicPostOwner
  tags: PublicPostTag[]
  published_at?: string | null
  created_at: string
  updated_at: string
  series?: PublicPostSeriesRecord | null
  topic?: PostTopicRef | null
  language?: PostLanguage | null
}

export interface PublicAuthor {
  id: number
  name: string
  bio?: string
  avatar_url?: string | null
  /** Followers of this writer; absent when the backend predates follows. */
  follower_count?: number
}

export interface PublicPostsPage {
  posts: PublicPostRecord[]
  page: number
  limit: number
  total: number
}

export interface BlogPostSummariesPage {
  posts: BlogPostSummary[]
  page: number
  limit: number
  total: number
  /** The language order the backend APPLIED (not the one asked for); absent on older backends. */
  languagePriority?: LanguagePriority
  /** The sort the backend APPLIED; absent on older backends and on endpoints without a sort. */
  sort?: ArchiveSort
  /** True when the list is ordered by language groups (browse), false for search results. */
  grouped?: boolean
}

export interface RelatedPostItem {
  post: BlogPostSummary
  score: number
}

/** Which list `/posts/trending` answered with: ranked by reads, or just the latest. */
export type TrendingSource = 'most_read' | 'latest'

export interface TrendingPosts {
  posts: BlogPostSummary[]
  source: TrendingSource
}

export interface BlogArchiveOptions {
  q?: string
  tags?: string[]
  /** A topic slug. Never empty: the backend reads an empty `topic=` as no filter. */
  topic?: string
  /** The reader's language order; sent only for `en` or `vi`. */
  languagePriority?: LanguagePriority
  /** Only blogs in this language; blogs with no detected language are excluded. */
  language?: PostLanguage
  /** `most_read` is sent; `latest` is the default and is never sent. Search ignores it. */
  sort?: ArchiveSort
  userId?: number | string
  page: number
  limit: number
}

// Blog author interface (extends base Author)
export interface BlogAuthor extends Author {
  bio?: string
  website?: string
}

// Complete blog post interface
export interface BlogPost extends BaseEntity, BlogMetadata {
  author: BlogAuthor
  content_markdown: string
  content_json: string
  slug: string
  viewCount?: number
  likeCount?: number
  user_id?: number
}

// Blog post creation data (for new posts)
export interface CreateBlogPostData extends Omit<BlogPost, keyof BaseEntity | 'slug'> {
  id?: string // Optional, will be generated if not provided
}

// Blog post update data (for existing posts)
export interface UpdateBlogPostData extends Partial<Omit<BlogPost, keyof BaseEntity>> {
  id: string // Required for updates
}

// Blog post summary (for listings)
export interface BlogSeriesContext {
  id: number
  slug: string
  title: string
  position: number
  total: number
}

export type BlogPostSummary = Pick<
  BlogPost,
  | 'id'
  | 'title'
  | 'subtitle'
  | 'excerpt'
  | 'author'
  | 'createdAt'
  | 'updatedAt'
  | 'readingTime'
  | 'tags'
  | 'featuredImage'
  | 'status'
  | 'slug'
  | 'viewCount'
  | 'likeCount'
> & {
  series?: BlogSeriesContext | null
  publishedAt?: string | null
  scheduledPublishAt?: string | null
  topic?: PostTopicRef | null
  language?: PostLanguage | null
}

// Blog storage operations result
export interface BlogStorageResult<T> {
  success: boolean
  data?: T
  error?: string
}

// Blog search and filter options
export interface BlogSearchOptions {
  query?: string
  author?: string
  tags?: string[]
  status?: BlogStatus
  sortBy?: 'createdAt' | 'updatedAt' | 'title' | 'viewCount' | 'author'
  sortOrder?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

// Backend API Response Types (matching api-docs.json)
export interface ListPostsResponse {
  data: BlogPost[]
  page: number
  limit: number
  total: number
}

export interface PostResponse {
  data: BlogPost
  message: string
}

export interface CreatePostRequest {
  title: string
  content_json: string
  content_markdown: string
  status?: 'draft' | 'published'
  tag_names?: string[]
}

export interface UpdatePostRequest {
  title: string
  content_json: string
  content_markdown: string
  status: 'draft' | 'published'
}

export interface PatchPostRequest {
  title?: string
  content_json?: string
  content_markdown?: string
  status?: 'draft' | 'published'
}

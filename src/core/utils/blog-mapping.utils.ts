import {
  BlogPost,
  BlogPostSummary,
  BlogStatus,
  PublicPostRecord,
  PostTopicRef,
  PublicPostSummaryRecord,
} from '../types/blog.types'
import { normalizePostLanguage } from './post-language.mjs'
import { isTopicSlug } from './public-topic-path.mjs'
import { buildExcerptFromMarkdown, extractPreviewText } from './markdown-preview.utils'

const DEFAULT_EXCERPT_LENGTH = 150
const DEFAULT_WORDS_PER_MINUTE = 200

export interface BlogMappingConfig {
  excerptLength?: number
  wordsPerMinute?: number
}

export function extractFirstImageFromMarkdown(content: string): string | undefined {
  if (!content) return undefined

  const markdownMatch = content.match(/!\[[^\]]*]\(([^)]+)\)/)
  if (markdownMatch?.[1]) {
    const raw = markdownMatch[1].trim()
    const urlMatch = raw.match(/^<([^>]+)>|^(\S+)/)
    const markdownUrl = urlMatch?.[1] || urlMatch?.[2]
    if (markdownUrl) return markdownUrl
  }

  const htmlMatch = content.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i)
  if (htmlMatch?.[1]) return htmlMatch[1]

  return undefined
}

/**
 * The image a card shows for a full post record: the chosen cover (`media://{id}`) when
 * the record has a valid one, else the first image of the Markdown.
 */
export function coverReferenceFor(record: {
  cover_media_id?: number | null
  content_markdown: string
}): string | undefined {
  const id = record.cover_media_id
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return `media://${id}`

  return extractFirstImageFromMarkdown(record.content_markdown)
}

export function calculateReadingTime(
  content: string,
  wordsPerMinute: number = DEFAULT_WORDS_PER_MINUTE,
): number {
  const words = extractPreviewText(content).split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / wordsPerMinute))
}

export function generateMarkdownExcerpt(
  content: string,
  maxLength: number = DEFAULT_EXCERPT_LENGTH,
): string {
  return buildExcerptFromMarkdown(content, maxLength)
}

/** A topic reference, or null when the API sent none or a malformed one. */
export function normalizeTopicRef(value: unknown): PostTopicRef | null {
  if (typeof value !== 'object' || value === null) return null
  const { id, slug, name } = value as Record<string, unknown>
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null
  if (!isTopicSlug(slug)) return null
  if (typeof name !== 'string' || !name.trim()) return null
  return { id, slug, name }
}

export function mapApiPostToSummary(
  post: PublicPostRecord,
  config: BlogMappingConfig = {},
): BlogPostSummary {
  const excerptLength = config.excerptLength ?? DEFAULT_EXCERPT_LENGTH
  const wordsPerMinute = config.wordsPerMinute ?? DEFAULT_WORDS_PER_MINUTE

  return {
    id: post.id.toString(),
    title: post.title,
    excerpt: generateMarkdownExcerpt(post.content_markdown, excerptLength),
    author: {
      id: post.owner?.id ?? post.user_id,
      username: post.owner?.name || post.user?.name || 'Anonymous',
      avatar: post.owner?.avatar_url || post.user?.avatar_url || undefined,
    },
    createdAt: post.created_at,
    updatedAt: post.updated_at,
    readingTime: calculateReadingTime(post.content_markdown, wordsPerMinute),
    tags: post.tags?.map((tag) => tag.name) || [],
    featuredImage: coverReferenceFor(post),
    status: post.status as BlogStatus,
    slug: post.id.toString(),
    publishedAt: post.published_at ?? null,
    scheduledPublishAt: post.scheduled_publish_at ?? null,
    topic: normalizeTopicRef(post.topic),
    language: normalizePostLanguage(post.language),
  }
}

export function mapApiPostSummaryToBlogSummary(post: PublicPostSummaryRecord): BlogPostSummary {
  return {
    id: post.id.toString(),
    title: post.title,
    excerpt: post.excerpt,
    author: {
      id: post.owner.id ?? post.user_id,
      username: post.owner.name || 'Anonymous',
      avatar: post.owner.avatar_url || undefined,
    },
    createdAt: post.created_at,
    updatedAt: post.updated_at,
    readingTime: Math.max(1, post.reading_time),
    tags: post.tags?.map((tag) => tag.name) || [],
    featuredImage: post.cover_image || undefined,
    status: post.status as BlogStatus,
    slug: post.id.toString(),
    publishedAt: post.published_at ?? null,
    topic: normalizeTopicRef(post.topic),
    language: normalizePostLanguage(post.language),
    series: post.series
      ? {
          id: post.series.id,
          slug: post.series.slug,
          title: post.series.title,
          position: post.series.position,
          total: post.series.total,
        }
      : null,
  }
}

export function enrichBlogPostDisplayFields(
  post: BlogPost,
  config: BlogMappingConfig = {},
): BlogPost {
  const excerptLength = config.excerptLength ?? DEFAULT_EXCERPT_LENGTH
  const wordsPerMinute = config.wordsPerMinute ?? DEFAULT_WORDS_PER_MINUTE

  return {
    ...post,
    excerpt: post.excerpt || generateMarkdownExcerpt(post.content_markdown, excerptLength),
    readingTime: post.readingTime || calculateReadingTime(post.content_markdown, wordsPerMinute),
    featuredImage: extractFirstImageFromMarkdown(post.content_markdown) || post.featuredImage,
  }
}

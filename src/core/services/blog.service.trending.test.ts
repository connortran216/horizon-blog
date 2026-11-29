import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../types/blog.types'
import type { IBlogRepository } from '../types/blog-repository.types'
import { BlogService } from './blog.service'

const post = (id: string): BlogPostSummary => ({
  id,
  title: `Blog ${id}`,
  excerpt: 'Excerpt',
  author: { id: 7, username: 'Author' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  readingTime: 4,
  tags: [],
  status: 'published',
  slug: id,
  publishedAt: null,
  series: null,
})

const serviceWith = (getTrendingPosts: ReturnType<typeof vi.fn>) =>
  new BlogService({ getTrendingPosts } as unknown as IBlogRepository)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('blog service most-read gate', () => {
  it('returns posts for a most_read source', async () => {
    const getTrendingPosts = vi.fn().mockResolvedValue({
      success: true,
      data: { posts: [post('2'), post('1')], source: 'most_read' },
    })

    const posts = await serviceWith(getTrendingPosts).getMostReadPosts(6)

    expect(getTrendingPosts).toHaveBeenCalledWith(6, {})
    expect(posts.map((item) => item.id)).toEqual(['2', '1'])
  })

  it('forwards the caller signal to the repository', async () => {
    const getTrendingPosts = vi.fn().mockResolvedValue({ success: false })
    const { signal } = new AbortController()

    await serviceWith(getTrendingPosts).getMostReadPosts(6, { signal })

    expect(getTrendingPosts).toHaveBeenCalledWith(6, { signal })
  })

  it('returns [] for a latest source', async () => {
    const getTrendingPosts = vi.fn().mockResolvedValue({
      success: true,
      data: { posts: [post('1')], source: 'latest' },
    })

    await expect(serviceWith(getTrendingPosts).getMostReadPosts()).resolves.toEqual([])
  })

  it('returns [] when the repository fails', async () => {
    const getTrendingPosts = vi.fn().mockResolvedValue({ success: false, error: 'nope' })

    await expect(serviceWith(getTrendingPosts).getMostReadPosts()).resolves.toEqual([])
  })

  it('returns [] when the repository throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const getTrendingPosts = vi.fn().mockRejectedValue(new Error('boom'))

    await expect(serviceWith(getTrendingPosts).getMostReadPosts()).resolves.toEqual([])
  })
})

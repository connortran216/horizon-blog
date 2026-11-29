import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiService } from '../services/api.service'
import { ApiBlogRepository } from './blog.repository'

const optionalAuth = { authMode: 'optional', allowGuestFallback: true }

afterEach(() => {
  vi.restoreAllMocks()
})

const detail = {
  data: {
    id: 3,
    slug: 'engineering',
    name: 'Engineering',
    description: 'How things are built.',
    hidden: false,
    post_count: 12,
    top_authors: [
      { id: 7, name: 'Ada', avatar_url: 'https://cdn.example.com/a.png', post_count: 5 },
      { id: 8, name: 'Linus', post_count: 3 },
      { id: 0, name: 'Broken', post_count: 1 },
      { id: 9, name: '  ', post_count: 1 },
    ],
  },
}

describe('getPublicTopic', () => {
  it('asks /topics/{slug} and maps top authors', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(detail)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getPublicTopic('engineering')

    expect(get).toHaveBeenCalledWith('/topics/engineering', undefined, optionalAuth)
    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      id: 3,
      slug: 'engineering',
      name: 'Engineering',
      description: 'How things are built.',
      postCount: 12,
      hidden: false,
      topAuthors: [
        { id: 7, name: 'Ada', avatarUrl: 'https://cdn.example.com/a.png', postCount: 5 },
        { id: 8, name: 'Linus', postCount: 3 },
      ],
    })
  })

  it('reports a 404 for an unknown topic', async () => {
    vi.spyOn(apiService, 'get').mockRejectedValue(new ApiError('Topic not found', 404))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getPublicTopic('nope')

    expect(result.success).toBe(false)
    expect(result.statusCode).toBe(404)
  })

  it('treats an answer for a different slug as unknown', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue({ data: { ...detail.data, slug: 'design' } })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getPublicTopic('engineering')

    expect(result.success).toBe(false)
    expect(result.statusCode).toBe(404)
  })

  it('refuses a non-slug without a request', async () => {
    const get = vi.spyOn(apiService, 'get')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getPublicTopic('//evil.com')

    expect(result.success).toBe(false)
    expect(get).not.toHaveBeenCalled()
  })
})

describe('getPublishedPostSummaries topic', () => {
  const page = { data: [], page: 1, limit: 10, total: 0 }

  it('forwards topic to /posts/summaries', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    await repository.getPublishedPostSummaries({ topic: 'engineering', page: 1, limit: 10 })

    expect(get).toHaveBeenCalledWith(
      '/posts/summaries',
      { page: 1, limit: 10, status: 'published', topic: 'engineering' },
      optionalAuth,
    )
  })

  it('never sends an empty topic, which would mean no filter', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getPublishedPostSummaries({ topic: '', page: 1, limit: 10 })

    expect(result.success).toBe(false)
    expect(get).not.toHaveBeenCalled()
  })
})

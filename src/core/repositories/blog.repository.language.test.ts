import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiService } from '../services/api.service'
import { ApiBlogRepository } from './blog.repository'

const optionalAuth = { authMode: 'optional', allowGuestFallback: true }

afterEach(() => {
  vi.restoreAllMocks()
})

const page = { data: [], page: 1, limit: 10, total: 0 }
const repo = () => new ApiBlogRepository({ cache: { enabled: false } })
const paramsOf = (get: { mock: { calls: unknown[][] } }, index = 0) =>
  get.mock.calls[index][1] as Record<string, unknown>

describe('language_priority on list requests', () => {
  it('omits language_priority for both', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().getPublishedPostSummaries({ page: 1, limit: 10, languagePriority: 'both' })
    await repo().getPublishedPostSummaries({ page: 1, limit: 10 })
    await repo().searchPostRecords({ q: 'x', page: 1, limit: 10, languagePriority: 'both' })
    await repo().getRelatedPosts('abc', 3, 'both')

    for (let i = 0; i < 4; i += 1) {
      expect(Object.keys(paramsOf(get, i))).not.toContain('language_priority')
    }
  })

  it('sends language_priority=vi on summaries', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().getPublishedPostSummaries({ page: 1, limit: 10, languagePriority: 'vi' })

    expect(get).toHaveBeenCalledWith(
      '/posts/summaries',
      { page: 1, limit: 10, status: 'published', language_priority: 'vi' },
      optionalAuth,
    )
  })

  it('sends it on search', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().searchPostRecords({ q: 'x', page: 1, limit: 10, languagePriority: 'en' })

    expect(get.mock.calls[0][0]).toBe('/search/posts')
    expect(paramsOf(get).language_priority).toBe('en')
  })

  it('sends it on related and keys the cache by it', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue({ data: [], limit: 3 } as never)
    const cached = new ApiBlogRepository()

    await cached.getRelatedPosts('abc', 3, 'vi')
    await cached.getRelatedPosts('abc', 3, 'vi')
    await cached.getRelatedPosts('abc', 3)

    expect(get).toHaveBeenCalledTimes(2)
    expect(get.mock.calls[0]).toEqual([
      '/posts/abc/related',
      { limit: 3, language_priority: 'vi' },
      optionalAuth,
    ])
    expect(get.mock.calls[1][1]).toEqual({ limit: 3 })
  })

  it('reads the echoed language_priority and sort', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue({
      ...page,
      language_priority: 'vi',
      sort: 'most_read',
    } as never)

    const result = await repo().getPublishedPostSummaries({
      page: 1,
      limit: 10,
      languagePriority: 'vi',
    })

    expect(result.data).toMatchObject({ languagePriority: 'vi', sort: 'most_read' })
  })

  it('leaves the echo undefined when the response has none', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    const result = await repo().getPublishedPostSummaries({
      page: 1,
      limit: 10,
      languagePriority: 'vi',
    })

    expect(result.data?.languagePriority).toBeUndefined()
    expect(result.data?.sort).toBeUndefined()
    expect(result.data).not.toHaveProperty('languagePriority')
  })

  it('never sends it on the most-read list', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue({ data: [], limit: 6, source: 'latest' } as never)

    await repo().getTrendingPosts(6)

    expect(get.mock.calls[0][0]).toBe('/posts/trending')
    expect(JSON.stringify(get.mock.calls[0])).not.toContain('language')
  })
})

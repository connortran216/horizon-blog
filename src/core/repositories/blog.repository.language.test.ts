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

  it('never sends it on the author archive', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().getPublicAuthorPosts('7', 1, 6)

    expect(get.mock.calls[0][0]).toBe('/posts/summaries')
    expect(JSON.stringify(get.mock.calls[0][1])).not.toContain('language')
  })

  it('never sends it on the most-read list', async () => {
    const get = vi
      .spyOn(apiService, 'get')
      .mockResolvedValue({ data: [], limit: 6, source: 'latest' } as never)

    await repo().getTrendingPosts(6)

    expect(get.mock.calls[0][0]).toBe('/posts/trending')
    expect(JSON.stringify(get.mock.calls[0])).not.toContain('language')
  })
})

describe('topic, language and sort on list requests', () => {
  it('sends topic, language and sort to summaries', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().getPublishedPostSummaries({
      page: 2,
      limit: 10,
      topic: 'engineering',
      language: 'vi',
      sort: 'most_read',
      languagePriority: 'en',
    })

    expect(get).toHaveBeenCalledWith(
      '/posts/summaries',
      {
        page: 2,
        limit: 10,
        status: 'published',
        topic: 'engineering',
        language: 'vi',
        sort: 'most_read',
        language_priority: 'en',
      },
      optionalAuth,
    )
  })

  it('sends topic and language to search but never sort', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().searchPostRecords({
      q: 'indexes',
      tags: ['database'],
      topic: 'engineering',
      language: 'en',
      sort: 'most_read',
      page: 1,
      limit: 10,
    })

    expect(get).toHaveBeenCalledWith(
      '/search/posts',
      { q: 'indexes', tags: 'database', page: 1, limit: 10, topic: 'engineering', language: 'en' },
      optionalAuth,
    )
    expect(Object.keys(paramsOf(get))).not.toContain('sort')
  })

  it('omits sort=latest', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().getPublishedPostSummaries({ page: 1, limit: 10, sort: 'latest' })

    expect(Object.keys(paramsOf(get))).not.toContain('sort')
  })

  it('refuses a value that is not allowed instead of sending it', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const bad = [
      { topic: '' },
      { topic: 'undefined ' },
      { language: '' },
      { language: 'null' },
      { sort: '' },
      { sort: 'undefined' },
    ] as unknown as Array<Record<string, string>>

    for (const options of bad) {
      const summaries = await repo().getPublishedPostSummaries({ page: 1, limit: 10, ...options })
      const search = await repo().searchPostRecords({ q: 'x', page: 1, limit: 10, ...options })
      expect(summaries.success).toBe(false)
      expect(search.success).toBe(false)
    }
    expect(get).not.toHaveBeenCalled()
  })

  it('never puts an empty or literal undefined/null value on any list request', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(page as never)

    await repo().getPublishedPostSummaries({ page: 1, limit: 10 })
    await repo().getPublishedPostSummaries({
      page: 1,
      limit: 10,
      tags: [],
      languagePriority: 'both',
    })
    await repo().searchPostRecords({ q: '', tags: [], page: 1, limit: 10 })
    await repo().getRelatedPosts('7', 3)

    for (const call of get.mock.calls) {
      for (const [key, value] of Object.entries(call[1] as Record<string, unknown>)) {
        expect(value, key).not.toBe('')
        expect(value, key).not.toBe('undefined')
        expect(value, key).not.toBe('null')
        expect(value, key).not.toBeNull()
      }
    }
  })
})

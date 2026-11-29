import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiBlogRepository } from '../repositories/blog.repository'
import { apiService } from './api.service'
import { BlogService } from './blog.service'

afterEach(() => {
  vi.restoreAllMocks()
})

const response = { data: [], page: 1, limit: 10, total: 0 }

describe('getPublishedArchivePosts grouping', () => {
  it('marks summaries results as grouped and search results as not grouped', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue(response as never)
    const service = new BlogService(new ApiBlogRepository({ cache: { enabled: false } }))

    const browse = await service.getPublishedArchivePosts({ page: 1, limit: 10 })
    const search = await service.getPublishedArchivePosts({ q: 'x', page: 1, limit: 10 })
    const tagged = await service.getPublishedArchivePosts({ tags: ['a'], page: 1, limit: 10 })

    expect(browse.grouped).toBe(true)
    expect(search.grouped).toBe(false)
    expect(tagged.grouped).toBe(false)
  })

  it('passes the language order to tag and topic lists', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(response as never)
    const service = new BlogService(new ApiBlogRepository({ cache: { enabled: false } }))

    await service.getPublishedTagPosts('ai', 1, 10, 'vi')
    await service.getPublishedTopicPosts('ai', 1, 10, 'en')

    expect(get.mock.calls[0][1]).toMatchObject({ tags: 'ai', language_priority: 'vi' })
    expect(get.mock.calls[1][1]).toMatchObject({ topic: 'ai', language_priority: 'en' })
  })
})

describe('archive routing with filters', () => {
  it('keeps search routing when tags are set together with a topic', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(response as never)
    const service = new BlogService(new ApiBlogRepository({ cache: { enabled: false } }))

    const page = await service.getPublishedArchivePosts({
      tags: ['react'],
      topic: 'engineering',
      language: 'en',
      sort: 'most_read',
      page: 1,
      limit: 10,
    })

    expect(get.mock.calls[0][0]).toBe('/search/posts')
    expect(get.mock.calls[0][1]).toMatchObject({
      tags: 'react',
      topic: 'engineering',
      language: 'en',
    })
    expect(get.mock.calls[0][1]).not.toHaveProperty('sort')
    expect(page.grouped).toBe(false)
    expect(page.sort).toBeUndefined()
  })

  it('returns the echoed sort on the summaries path', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue({ ...response, sort: 'latest' } as never)
    const service = new BlogService(new ApiBlogRepository({ cache: { enabled: false } }))

    const page = await service.getPublishedArchivePosts({ sort: 'most_read', page: 1, limit: 10 })

    expect(page.sort).toBe('latest')
  })
})

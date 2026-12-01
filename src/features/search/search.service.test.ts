import { describe, expect, it, vi } from 'vitest'

import type { PublicPostSummaryRecord } from '../../core'
import { SearchApi } from './search.api'
import { SearchService } from './search.service'
import type { ApiSearchResponse } from './search.types'

const postRecord = (id: number, over: Partial<PublicPostSummaryRecord> = {}) =>
  ({
    id,
    user_id: 7,
    title: `Blog ${id}`,
    excerpt: 'x',
    reading_time: 3,
    status: 'published',
    owner: { id: 7, name: 'Connor' },
    tags: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    topic: { id: 2, slug: 'ai', name: 'AI' },
    language: 'vi',
    ...over,
  }) as PublicPostSummaryRecord

const response = (over: Partial<ApiSearchResponse> = {}): ApiSearchResponse => ({
  query: 'go',
  language_priority: 'both',
  posts: { data: [postRecord(1)], total: 9 },
  authors: [{ id: 7, name: 'Connor Tran', post_count: 3 }],
  topics: [{ id: 2, slug: 'ai', name: 'AI', description: 'd', post_count: 4 }],
  ...over,
})

const serviceWith = (reply: unknown = response()) => {
  const get = vi.fn().mockResolvedValue(reply)
  return { get, service: new SearchService(new SearchApi({ get })) }
}

describe('SearchService', () => {
  it('asks /search with q, limit 5 and no language_priority for both', async () => {
    const { get, service } = serviceWith()

    await service.search('go', { languagePriority: 'both' })

    expect(get).toHaveBeenCalledTimes(1)
    const [endpoint, params, options] = get.mock.calls[0]
    expect(endpoint).toBe('/search')
    expect(params).toEqual({ q: 'go', limit: 5, language_priority: undefined })
    expect(options).toMatchObject({ authMode: 'optional', allowGuestFallback: true })
  })

  it('sends language_priority=vi', async () => {
    const { get, service } = serviceWith()

    await service.search('go', { languagePriority: 'vi' })

    expect(get.mock.calls[0][1]).toEqual({ q: 'go', limit: 5, language_priority: 'vi' })
  })

  it('maps posts, authors and topics with their links', async () => {
    const { service } = serviceWith()

    const result = await service.search('go', {})

    expect(result.posts.map((post) => post.title)).toEqual(['Blog 1'])
    expect(result.posts[0].topic?.name).toBe('AI')
    expect(result.posts[0].language).toBe('vi')
    expect(result.postTotal).toBe(9)
    expect(result.authors).toEqual([
      expect.objectContaining({
        id: 7,
        name: 'Connor Tran',
        postCount: 3,
        href: expect.stringMatching(/^\/authors\/connor-tran-[A-Za-z0-9]+$/),
      }),
    ])
    expect(result.authors[0]).not.toHaveProperty('bio')
    expect(result.topics).toEqual([{ slug: 'ai', name: 'AI', postCount: 4, href: '/topics/ai' }])
  })

  it('treats a missing group as empty', async () => {
    const { service } = serviceWith({ query: 'go' })

    const result = await service.search('go', {})

    expect(result).toEqual({ posts: [], postTotal: 0, authors: [], topics: [] })
  })

  it('drops an author or topic whose link cannot be built', async () => {
    const { service } = serviceWith(
      response({
        authors: [
          { id: 99999999999, name: 'Too Big', post_count: 1 },
          { id: 7, name: 'Fine', post_count: 1 },
        ],
        topics: [
          { id: 1, slug: 'Not A Slug!', name: 'Bad', description: '', post_count: 1 },
          { id: 2, slug: 'ai', name: 'AI', description: '', post_count: 1 },
        ],
      }),
    )

    const result = await service.search('go', {})

    expect(result.authors.map((author) => author.name)).toEqual(['Fine'])
    expect(result.topics.map((topic) => topic.slug)).toEqual(['ai'])
  })

  it('forwards the abort signal', async () => {
    const { get, service } = serviceWith()
    const controller = new AbortController()

    await service.search('go', { signal: controller.signal })

    expect(get.mock.calls[0][2].signal).toBe(controller.signal)
  })
})

import { describe, expect, it, vi } from 'vitest'

import type { PublicPostSummaryRecord } from '../../core'
import { AccessTokenStore } from '../../core/services/access-token.store'
import { ApiService } from '../../core/services/api.service'
import { AuthInterceptor } from '../../core/services/auth.interceptor'
import { FeedApi } from './feed.api'
import { FeedService } from './feed.service'
import type { ApiFeedResponse } from './feed.types'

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

const forYou = (over: Partial<ApiFeedResponse> = {}): ApiFeedResponse => ({
  data: [postRecord(1), postRecord(2, { language: 'en' })],
  page: 1,
  limit: 10,
  total: 12,
  language_priority: 'vi',
  feed: 'for_you',
  personalized: true,
  ...over,
})

const serviceWith = (reply: unknown = forYou()) => {
  const get = vi.fn().mockResolvedValue(reply)
  return { get, service: new FeedService(new FeedApi({ get })) }
}

const requestFor = async (
  kind: 'for-you' | 'following',
  languagePriority: 'both' | 'en' | 'vi',
  signal?: AbortSignal,
) => {
  const fetcher = vi.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify({ data: [], page: 1, limit: 10, total: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  )
  const http = new ApiService(
    'https://api.example.com',
    new AuthInterceptor(new AccessTokenStore()),
    { refreshAccessToken: vi.fn() },
    fetcher,
  )
  await new FeedApi(http).getFeed(kind, { page: 1, limit: 10, languagePriority, signal })
  return new URL(String(fetcher.mock.calls[0][0]))
}

describe('FeedService', () => {
  it('asks /feed/for-you with page, limit and language_priority both', async () => {
    const { get, service } = serviceWith()

    await service.getFeed('for-you', { page: 1, limit: 10, languagePriority: 'both' })

    const [endpoint, params] = get.mock.calls[0]
    expect(endpoint).toBe('/feed/for-you')
    expect(params).toEqual({ page: 1, limit: 10, language_priority: 'both' })
  })

  it('asks /feed/following with vi', async () => {
    const { get, service } = serviceWith(forYou({ feed: 'following' }))

    await service.getFeed('following', { page: 3, limit: 10, languagePriority: 'vi' })

    const [endpoint, params] = get.mock.calls[0]
    expect(endpoint).toBe('/feed/following')
    expect(params).toEqual({ page: 3, limit: 10, language_priority: 'vi' })
  })

  it('never sends an empty or undefined parameter', async () => {
    const url = await requestFor('for-you', undefined as unknown as 'both')

    expect(url.pathname).toBe('/feed/for-you')
    expect(url.search).toBe('?page=1&limit=10&language_priority=both')
    expect(url.searchParams.has('feed')).toBe(false)
  })

  it('sends en as it is', async () => {
    const url = await requestFor('following', 'en')

    expect(url.search).toBe('?page=1&limit=10&language_priority=en')
  })

  it('maps posts, total, echo and personalized', async () => {
    const { service } = serviceWith()

    const page = await service.getFeed('for-you', { page: 1, limit: 10, languagePriority: 'vi' })

    expect(page.posts.map((post) => post.id)).toEqual(['1', '2'])
    expect(page.posts[1].language).toBe('en')
    expect(page).toMatchObject({
      page: 1,
      limit: 10,
      total: 12,
      languagePriority: 'vi',
      feed: 'for-you',
      personalized: true,
    })
    expect(page.hasFollows).toBeUndefined()
  })

  it('maps has_follows and an echo it does not know to both', async () => {
    const { service } = serviceWith(
      forYou({
        feed: 'following',
        data: [],
        total: 0,
        personalized: undefined,
        has_follows: false,
        language_priority: 'xx',
      }),
    )

    const page = await service.getFeed('following', { page: 1, limit: 10, languagePriority: 'en' })

    expect(page).toMatchObject({
      posts: [],
      total: 0,
      languagePriority: 'both',
      feed: 'following',
      hasFollows: false,
    })
    expect(page.personalized).toBeUndefined()
  })

  it('treats a missing data array as an empty list', async () => {
    const { service } = serviceWith(forYou({ data: undefined, total: 0 }))

    const page = await service.getFeed('for-you', { page: 1, limit: 10, languagePriority: 'both' })

    expect(page.posts).toEqual([])
  })

  it('forwards the abort signal', async () => {
    const { get, service } = serviceWith()
    const controller = new AbortController()

    await service.getFeed('for-you', {
      page: 1,
      limit: 10,
      languagePriority: 'both',
      signal: controller.signal,
    })

    expect(get.mock.calls[0][2]).toEqual({ signal: controller.signal })
  })

  it('keeps the default required auth: a guest gets 401, never a silent fallback', async () => {
    const { get, service } = serviceWith()

    await service.getFeed('for-you', { page: 1, limit: 10, languagePriority: 'both' })

    expect(get.mock.calls[0][2]).not.toHaveProperty('authMode')
  })
})

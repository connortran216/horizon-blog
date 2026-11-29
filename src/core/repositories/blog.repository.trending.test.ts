import { afterEach, describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../services/access-token.store'
import { ApiError, ApiService, ApiTimeoutError, apiService } from '../services/api.service'
import { AuthInterceptor } from '../services/auth.interceptor'
import { ApiTrendingPostsResponse } from '../types/blog-service.types'
import { ApiBlogRepository } from './blog.repository'

const item = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  user_id: 7,
  title: `Blog ${id}`,
  excerpt: `Excerpt ${id}`,
  reading_time: 4,
  owner: { id: 7, name: 'Author' },
  tags: [{ id: 3, name: 'performance' }],
  status: 'published' as const,
  created_at: '2026-06-01T00:00:00Z',
  updated_at: '2026-06-02T00:00:00Z',
  ...extra,
})

const trendingResponse = (
  source: ApiTrendingPostsResponse['source'] = 'most_read',
): ApiTrendingPostsResponse => ({
  data: [item(30), item(10), item(20)],
  limit: 6,
  source,
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('blog repository trending contract', () => {
  it('requests /posts/trending with the limit and optional auth', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(trendingResponse())
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    await repository.getTrendingPosts(4)

    expect(get).toHaveBeenCalledWith(
      '/posts/trending',
      { limit: 4 },
      {
        authMode: 'optional',
        allowGuestFallback: true,
        timeoutMs: 3000,
        signal: expect.any(AbortSignal),
      },
    )
  })

  it('maps items in returned order and keeps the source', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue(trendingResponse('latest'))
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getTrendingPosts()

    expect(result.success).toBe(true)
    expect(result.data?.source).toBe('latest')
    expect(result.data?.posts.map((post) => post.id)).toEqual(['30', '10', '20'])
    expect(result.data?.posts[0]).toMatchObject({ title: 'Blog 30', tags: ['performance'] })
  })

  it('drops view counts the backend may send', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue({
      ...trendingResponse(),
      data: [item(1, { view_count: 1234, views: 99 })],
    })
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getTrendingPosts()

    expect(JSON.stringify(result.data)).not.toMatch(/1234|view/i)
  })

  it('returns a failed result when the request rejects or times out', async () => {
    const repository = new ApiBlogRepository({ cache: { enabled: false } })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const get = vi.spyOn(apiService, 'get')

    get.mockRejectedValueOnce(new Error('boom'))
    expect(await repository.getTrendingPosts()).toMatchObject({ success: false })

    get.mockRejectedValueOnce(new ApiTimeoutError(3000))
    expect(await repository.getTrendingPosts()).toMatchObject({ success: false })
  })

  it('returns a failed result for a malformed payload', async () => {
    const repository = new ApiBlogRepository({ cache: { enabled: false } })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const get = vi.spyOn(apiService, 'get')

    get.mockResolvedValueOnce({ source: 'most_read' } as unknown as ApiTrendingPostsResponse)
    expect(await repository.getTrendingPosts()).toMatchObject({ success: false })

    get.mockResolvedValueOnce({ data: [null], source: 'most_read' } as never)
    expect(await repository.getTrendingPosts()).toMatchObject({ success: false })

    get.mockResolvedValueOnce({ data: [item(1)], source: 'nonsense' } as never)
    expect(await repository.getTrendingPosts()).toMatchObject({ success: false })
  })

  it('caches by limit', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(trendingResponse())
    const repository = new ApiBlogRepository()

    await repository.getTrendingPosts(6)
    await repository.getTrendingPosts(6)
    await repository.getTrendingPosts(3)

    expect(get).toHaveBeenCalledTimes(2)
  })

  it('gives up after 3 seconds and a late answer never lands', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    // A fetch that honours its abort signal, and would answer at 5 seconds.
    const fetcher = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
          setTimeout(
            () => resolve(new Response(JSON.stringify(trendingResponse()), { status: 200 })),
            5000,
          )
        }),
    )
    const api = new ApiService(
      'https://api.example.com',
      new AuthInterceptor(new AccessTokenStore()),
      { refreshAccessToken: vi.fn() },
      fetcher,
    )
    vi.spyOn(apiService, 'get').mockImplementation((...args) => api.get(...args))
    const repository = new ApiBlogRepository()

    const pending = repository.getTrendingPosts()
    await vi.advanceTimersByTimeAsync(2999)
    const settled = vi.fn()
    void pending.then(settled)
    expect(settled).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    await expect(pending).resolves.toMatchObject({ success: false })

    // The answer that would have arrived at 5 seconds was aborted, not queued.
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
  describe('whole-request budget', () => {
    const apiWith = (fetcher: typeof fetch) =>
      new ApiService(
        'https://api.example.com',
        new AuthInterceptor(new AccessTokenStore()),
        { refreshAccessToken: vi.fn() },
        fetcher,
      )

    it('aborts a body that is still streaming after 3 seconds', async () => {
      vi.useFakeTimers()
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      let bodySignal: AbortSignal | undefined
      // Headers arrive at 1s; the body would finish at 6s and rejects on abort.
      const fetcher = vi.fn<typeof fetch>(
        (_input, init) =>
          new Promise<Response>((resolve) => {
            setTimeout(() => {
              bodySignal = init?.signal ?? undefined
              const response = new Response(null, { status: 200 })
              response.json = () =>
                new Promise((res, reject) => {
                  init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
                  setTimeout(() => res(trendingResponse()), 5000)
                })
              resolve(response)
            }, 1000)
          }),
      )
      const api = apiWith(fetcher)
      vi.spyOn(apiService, 'get').mockImplementation((...args) => api.get(...args))
      const repository = new ApiBlogRepository({ cache: { enabled: false } })

      const pending = repository.getTrendingPosts()
      await vi.advanceTimersByTimeAsync(2999)
      expect(bodySignal?.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)

      await expect(pending).resolves.toMatchObject({ success: false })
      expect(bodySignal?.aborted).toBe(true)
      expect(error).not.toHaveBeenCalled()
    })

    it('stops when the caller aborts, without logging', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const fetcher = vi.fn<typeof fetch>(
        (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
          }),
      )
      const api = apiWith(fetcher)
      vi.spyOn(apiService, 'get').mockImplementation((...args) => api.get(...args))
      const repository = new ApiBlogRepository({ cache: { enabled: false } })
      const controller = new AbortController()

      const pending = repository.getTrendingPosts(6, { signal: controller.signal })
      controller.abort()

      await expect(pending).resolves.toMatchObject({ success: false })
      expect(error).not.toHaveBeenCalled()
    })
  })

  describe('failure logging', () => {
    const logged = async (failure: unknown) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      vi.spyOn(apiService, 'get').mockRejectedValue(failure)
      const repository = new ApiBlogRepository({ cache: { enabled: false } })
      await repository.getTrendingPosts()
      return error.mock.calls.length
    }

    it('does not log an HTTP 404 (endpoint not deployed yet)', async () => {
      expect(await logged(new ApiError('Not Found', 404))).toBe(0)
    })

    it('does not log a timeout or abort', async () => {
      expect(await logged(new ApiTimeoutError(3000))).toBe(0)
      expect(await logged(new DOMException('aborted', 'AbortError'))).toBe(0)
    })

    it('still logs other failures', async () => {
      expect(await logged(new ApiError('Server Error', 500))).toBe(1)
    })
  })
})

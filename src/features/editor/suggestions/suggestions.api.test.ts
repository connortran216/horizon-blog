import { describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../../core/services/access-token.store'
import { ApiError, ApiService } from '../../../core/services/api.service'
import { AuthInterceptor } from '../../../core/services/auth.interceptor'
import { requestSuggestions, SUGGESTIONS_TIMEOUT_MS } from './suggestions.api'

const apiWith = (body: unknown, status = 200) => {
  const fetcher = vi.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
  )
  const http = new ApiService(
    'https://api.example.com',
    new AuthInterceptor(new AccessTokenStore()),
    { refreshAccessToken: vi.fn() },
    fetcher,
  )

  return { fetcher, http }
}

const good = {
  data: {
    tags: [
      { name: 'go', existing: true },
      { name: 'pools', existing: false },
    ],
    description: 'x',
  },
}

describe('requestSuggestions', () => {
  it('posts with a 25 s deadline and the signal, and nothing else', async () => {
    const { fetcher, http } = apiWith(good)
    const controller = new AbortController()

    const result = await requestSuggestions(76, { signal: controller.signal }, http)

    expect(result).toEqual({
      tags: [
        { name: 'go', existing: true },
        { name: 'pools', existing: false },
      ],
      description: 'x',
    })
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(String(url)).pathname).toBe('/posts/76/suggestions')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBeUndefined()
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    expect(SUGGESTIONS_TIMEOUT_MS).toBe(25_000)
  })

  it('applies the 25 s deadline through the shared request deadline', async () => {
    vi.useFakeTimers()
    try {
      const fetcher = vi.fn<typeof fetch>(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
          }),
      )
      const http = new ApiService(
        'https://api.example.com',
        new AuthInterceptor(new AccessTokenStore()),
        { refreshAccessToken: vi.fn() },
        fetcher,
      )
      const pending = requestSuggestions(76, {}, http).catch((error: unknown) => error)

      await vi.advanceTimersByTimeAsync(10_001)
      let settled = false
      void pending.then(() => {
        settled = true
      })
      await vi.advanceTimersByTimeAsync(0)
      expect(settled).toBe(false)

      await vi.advanceTimersByTimeAsync(15_000)
      expect(await pending).toMatchObject({ status: 0 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('treats a malformed body as a failed suggestion', async () => {
    for (const body of [
      { data: { tags: 'go', description: null } },
      { data: { tags: [{ name: 4, existing: true }], description: null } },
      { data: { tags: [], description: 5 } },
      { data: null },
      {},
    ]) {
      const { http } = apiWith(body)
      const failure = await requestSuggestions(76, {}, http).catch((error: unknown) => error)

      expect(failure).toBeInstanceOf(ApiError)
      expect(failure).toMatchObject({ status: 502 })
    }
  })

  it('accepts an empty answer and a null description', async () => {
    const { http } = apiWith({ data: { tags: [], description: null } })

    await expect(requestSuggestions(76, {}, http)).resolves.toEqual({ tags: [], description: null })
  })

  it('keeps Retry-After on a 503 so busy can be told from off', async () => {
    const busy = new ApiService(
      'https://api.example.com',
      new AuthInterceptor(new AccessTokenStore()),
      { refreshAccessToken: vi.fn() },
      vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({ error: 'busy' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '5' },
          }),
      ),
    )
    const off = apiWith({ error: 'AI suggestions are not available' }, 503).http

    await expect(requestSuggestions(76, {}, busy)).rejects.toMatchObject({
      status: 503,
      retryAfterMs: 5000,
    })
    await expect(requestSuggestions(76, {}, off)).rejects.toMatchObject({
      status: 503,
      retryAfterMs: undefined,
    })
  })

  it('surfaces the backend status and Retry-After', async () => {
    const { http } = apiWith({ error: 'AI suggestions are not available' }, 503)

    await expect(requestSuggestions(76, {}, http)).rejects.toMatchObject({ status: 503 })
    await expect(requestSuggestions(0, {}, http)).rejects.toThrow(RangeError)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../core/services/access-token.store'
import { ApiService, ApiTimeoutError } from '../../core/services/api.service'
import { AuthInterceptor } from '../../core/services/auth.interceptor'
import { IMPORT_URL_TIMEOUT_MS, ImportResponseError } from './import.logic'
import { importFromMarkdown, importFromUrl } from './import.api'

const good = {
  data: {
    post: { id: 41, title: 'T' },
    images: [
      {
        source_url: 'https://cdn.example.com/a.png',
        status: 'imported',
        reason: null,
        media_id: 3,
      },
      {
        source_url: 'https://cdn.example.com/b.png',
        status: 'skipped',
        reason: 'blocked',
        media_id: null,
      },
    ],
  },
}

/** Never answers; rejects with the signal's reason when the request is aborted. */
const hanging = (_url: RequestInfo | URL, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })

const apiWith = (respond: typeof fetch | (() => Promise<Response>)) => {
  const fetcher = vi.fn<typeof fetch>(respond as typeof fetch)
  const http = new ApiService(
    'https://api.example.com',
    new AuthInterceptor(new AccessTokenStore()),
    { refreshAccessToken: vi.fn() },
    fetcher,
  )

  return { fetcher, http }
}

const created =
  (body: unknown = good, status = 201) =>
  async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })

afterEach(() => vi.useRealTimers())

describe('importFromUrl', () => {
  it('sends the url as JSON with a 35 s deadline and the signal', async () => {
    const { fetcher, http } = apiWith(created())
    const controller = new AbortController()

    const result = await importFromUrl('  https://dev.to/a/b ', { signal: controller.signal }, http)

    expect(IMPORT_URL_TIMEOUT_MS).toBe(35_000)
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(String(url)).pathname).toBe('/posts/import/url')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ url: 'https://dev.to/a/b' })
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    expect(result.post.id).toBe(41)
    expect(result.images.map((item) => item.status)).toEqual(['imported', 'skipped'])
  })

  it('lets the caller abort the request', async () => {
    const { fetcher, http } = apiWith(hanging)
    const controller = new AbortController()
    void importFromUrl('https://dev.to/a', { signal: controller.signal }, http).catch(() => {})
    await Promise.resolve()
    const signal = fetcher.mock.calls[0][1]?.signal as AbortSignal

    expect(signal.aborted).toBe(false)
    controller.abort()
    expect(signal.aborted).toBe(true)
  })

  it('does not retry after a timeout', async () => {
    vi.useFakeTimers()
    const { fetcher, http } = apiWith(hanging)
    const settled = importFromUrl('https://dev.to/a', {}, http).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(25_001)

    expect(await settled).toBeInstanceOf(ApiTimeoutError)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('does not retry after a server error either', async () => {
    const { fetcher, http } = apiWith(created({ error: 'x' }, 503))

    await expect(importFromUrl('https://dev.to/a', {}, http)).rejects.toMatchObject({ status: 503 })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('accepts a 201 whose post has only an id, title and status', async () => {
    for (const body of [
      { data: { post: { id: 41, title: 'T', status: 'draft' }, images: [] } },
      { data: { post: { id: 41, title: 'T', status: 'draft' } } },
    ]) {
      const { http } = apiWith(created(body))

      await expect(importFromUrl('https://dev.to/a', {}, http)).resolves.toMatchObject({
        post: { id: 41 },
        images: [],
      })
    }
  })

  it('treats a body without a post id or an image list as a failed import', async () => {
    for (const body of [
      {},
      { data: { post: {}, images: [] } },
      { data: { post: { id: 4 }, images: 'many' } },
      { data: { post: { id: 4 }, images: [{ source_url: 1, status: 'imported' }] } },
      { data: { post: { id: 4 }, images: [{ source_url: 'x', status: 'weird' }] } },
    ]) {
      const { http } = apiWith(created(body))

      await expect(importFromUrl('https://dev.to/a', {}, http)).rejects.toBeInstanceOf(
        ImportResponseError,
      )
    }
  })
})

describe('importFromMarkdown', () => {
  const file = new File(['# Title\n\nBody'], 'post.md', { type: 'text/markdown' })

  it('sends the file as multipart field "file" and original_url only when given', async () => {
    const withOriginal = apiWith(created())
    await importFromMarkdown(file, ' https://dev.to/a ', {}, withOriginal.http)
    const body = withOriginal.fetcher.mock.calls[0][1]?.body as FormData

    expect(new URL(String(withOriginal.fetcher.mock.calls[0][0])).pathname).toBe(
      '/posts/import/markdown',
    )
    expect(body).toBeInstanceOf(FormData)
    expect((body.get('file') as File).name).toBe('post.md')
    expect(body.get('original_url')).toBe('https://dev.to/a')

    const without = apiWith(created())
    await importFromMarkdown(file, '   ', {}, without.http)
    const bare = without.fetcher.mock.calls[0][1]?.body as FormData

    expect(bare.has('original_url')).toBe(false)
    expect(bare.has('file')).toBe(true)
  })

  it('does not retry after a timeout', async () => {
    vi.useFakeTimers()
    const { fetcher, http } = apiWith(hanging)
    const settled = importFromMarkdown(file, '', {}, http).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(61_000)

    expect(await settled).toBeInstanceOf(ApiTimeoutError)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

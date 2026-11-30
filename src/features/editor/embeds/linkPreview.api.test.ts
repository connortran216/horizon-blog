import { describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../../core/services/access-token.store'
import { ApiError, ApiService } from '../../../core/services/api.service'
import { AuthInterceptor } from '../../../core/services/auth.interceptor'
import { LinkPreviewApi } from './linkPreview.api'

const apiWith = (response: Response) => {
  const fetcher = vi.fn<typeof fetch>(async () => response)
  const http = new ApiService(
    'https://api.example.com',
    new AuthInterceptor(new AccessTokenStore()),
    { refreshAccessToken: vi.fn() },
    fetcher,
  )

  return { api: new LinkPreviewApi(http), fetcher }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

describe('LinkPreviewApi', () => {
  it('posts the url with the signal', async () => {
    const { api, fetcher } = apiWith(
      json({
        data: {
          url: 'https://dev.to/a',
          title: 'A',
          description: null,
          image_url: null,
          site_name: 'DEV',
        },
      }),
    )
    const controller = new AbortController()

    const preview = await api.preview('https://dev.to/a', { signal: controller.signal })
    const [address, init] = fetcher.mock.calls[0]

    expect(new URL(String(address)).pathname).toBe('/link-previews')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ url: 'https://dev.to/a' })
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    expect(preview).toEqual({
      url: 'https://dev.to/a',
      title: 'A',
      description: null,
      image_url: null,
      site_name: 'DEV',
    })
  })

  it('rejects a malformed body', async () => {
    await expect(apiWith(json({})).api.preview('https://a.test')).rejects.toThrow(
      'Unexpected link preview response',
    )
    await expect(
      apiWith(json({ data: { url: 5, site_name: 'x' } })).api.preview('https://a.test'),
    ).rejects.toThrow('Unexpected link preview response')
    await expect(
      apiWith(
        json({ data: { url: 'https://a.test', site_name: 'x', title: { a: 1 } } }),
      ).api.preview('https://a.test'),
    ).rejects.toThrow('Unexpected link preview response')
  })

  it('carries Retry-After on a 429 and a 503', async () => {
    const limited = await apiWith(json({ error: 'slow down' }, 429, { 'Retry-After': '3' }))
      .api.preview('https://a.test')
      .catch((error: unknown) => error)
    const busy = await apiWith(
      json({ error: 'Link previews are busy, try again shortly' }, 503, { 'Retry-After': '5' }),
    )
      .api.preview('https://a.test')
      .catch((error: unknown) => error)

    expect(limited).toBeInstanceOf(ApiError)
    expect((limited as ApiError).retryAfterMs).toBe(3000)
    expect((busy as ApiError).status).toBe(503)
    expect((busy as ApiError).retryAfterMs).toBe(5000)
  })
})

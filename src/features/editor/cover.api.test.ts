import { describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../core/services/access-token.store'
import { ApiError, ApiService } from '../../core/services/api.service'
import { AuthInterceptor } from '../../core/services/auth.interceptor'
import { setPostCover } from './cover.api'

const apiWith = (status: number, body: unknown) => {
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

describe('setPostCover', () => {
  it('sends media_id null to reset', async () => {
    const { fetcher, http } = apiWith(200, {
      data: { post_id: 7, cover_media_id: null, cover_image: 'media://3' },
    })

    await setPostCover(7, null, {}, http)

    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(String(url)).pathname).toBe('/posts/7/cover')
    expect(init?.method).toBe('PUT')
    expect(init?.body).toBe('{"media_id":null}')
  })

  it('maps the response', async () => {
    const { fetcher, http } = apiWith(200, {
      data: { post_id: 7, cover_media_id: 12, cover_image: 'media://12' },
    })

    await expect(setPostCover(7, 12, {}, http)).resolves.toEqual({
      postId: 7,
      coverMediaId: 12,
      coverImage: 'media://12',
    })
    expect(fetcher.mock.calls[0][1]?.body).toBe('{"media_id":12}')
  })

  it('surfaces 404 Media not found as an ApiError', async () => {
    const { http } = apiWith(404, { error: 'Media not found' })

    const failure = await setPostCover(7, 99, {}, http).catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(ApiError)
    expect(failure).toMatchObject({ status: 404, message: 'Media not found' })
  })

  it('refuses a malformed response and an invalid id without a request', async () => {
    const bad = apiWith(200, { data: { post_id: 7, cover_media_id: 'x' } })

    await expect(setPostCover(7, 1, {}, bad.http)).rejects.toThrow('Unexpected cover response')
    await expect(setPostCover(7, 1.5, {}, bad.http)).rejects.toThrow(RangeError)
    expect(bad.fetcher).toHaveBeenCalledTimes(1)
  })
})

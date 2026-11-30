import { describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../core/services/access-token.store'
import { ApiService } from '../../core/services/api.service'
import { AuthInterceptor } from '../../core/services/auth.interceptor'
import { FollowApi } from './follow.api'

const answer = { data: { user_id: 12, following: true, follower_count: 34 } }

const apiWith = () => {
  const fetcher = vi.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify(answer), {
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

  return { fetcher, api: new FollowApi(http) }
}

describe('FollowApi', () => {
  it('asks /users/{id}/follow with the signal', async () => {
    const { api, fetcher } = apiWith()
    const controller = new AbortController()

    const state = await api.getFollowState(12, { signal: controller.signal })

    expect(state).toEqual({ user_id: 12, following: true, follower_count: 34 })
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(String(url)).pathname).toBe('/users/12/follow')
    expect(init?.method).toBe('GET')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it('posts and deletes on the same path', async () => {
    const { api, fetcher } = apiWith()

    await api.follow(12)
    await api.unfollow(12)

    const calls = fetcher.mock.calls.map(([url, init]) => [
      init?.method,
      new URL(String(url)).pathname,
    ])
    expect(calls).toEqual([
      ['POST', '/users/12/follow'],
      ['DELETE', '/users/12/follow'],
    ])
  })

  it('refuses an id outside the 32-bit range without a request', async () => {
    const { api, fetcher } = apiWith()

    await expect(api.follow(2_147_483_648)).rejects.toThrow(RangeError)
    await expect(api.getFollowState(0)).rejects.toThrow(RangeError)
    await expect(api.unfollow(1.5)).rejects.toThrow(RangeError)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('refuses a malformed answer', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ data: { following: 'yes' } }),
      post: vi.fn(),
      delete: vi.fn(),
    }

    await expect(new FollowApi(http).getFollowState(12)).rejects.toThrow(
      'Unexpected follow response',
    )
  })
})

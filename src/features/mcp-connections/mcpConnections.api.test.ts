import { describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../core/services/access-token.store'
import { ApiService } from '../../core/services/api.service'
import { AuthInterceptor } from '../../core/services/auth.interceptor'
import { disconnectMcpConnection, listMcpConnections } from './mcpConnections.api'

const apiWith = (response: () => Response) => {
  const fetcher = vi.fn<typeof fetch>(async () => response())
  const http = new ApiService(
    'https://api.example.com',
    new AuthInterceptor(new AccessTokenStore()),
    { refreshAccessToken: vi.fn() },
    fetcher,
  )

  return { fetcher, http }
}

describe('mcpConnections api', () => {
  it('lists from /users/me with the signal', async () => {
    const row = { client_id: 'c1', client_name: 'Claude' }
    const { fetcher, http } = apiWith(
      () =>
        new Response(JSON.stringify({ data: [row] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    const controller = new AbortController()

    const rows = await listMcpConnections({ signal: controller.signal }, http)

    expect(rows).toEqual([row])
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(String(url)).pathname).toBe('/users/me/mcp-connections')
    expect(init?.method).toBe('GET')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it('treats a missing data array as an empty list', async () => {
    const { http } = apiWith(
      () =>
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )

    expect(await listMcpConnections({}, http)).toEqual([])
  })

  it('encodes the client id in the delete path', async () => {
    const { fetcher, http } = apiWith(() => new Response(null, { status: 204 }))

    await disconnectMcpConnection('a b/c?d', http)

    const [url, init] = fetcher.mock.calls[0]
    expect(String(url)).toContain('/users/me/mcp-connections/a%20b%2Fc%3Fd')
    expect(init?.method).toBe('DELETE')
  })
})

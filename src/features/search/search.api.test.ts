import { describe, expect, it, vi } from 'vitest'

import { AccessTokenStore } from '../../core/services/access-token.store'
import { ApiService } from '../../core/services/api.service'
import { AuthInterceptor } from '../../core/services/auth.interceptor'
import { SearchApi } from './search.api'

const requestFor = async (q: string, languagePriority: 'both' | 'en' | 'vi') => {
  const fetcher = vi.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify({}), {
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

  await new SearchApi(http).search(q, { languagePriority })

  return new URL(String(fetcher.mock.calls[0][0]))
}

describe('SearchApi', () => {
  it('sends the query as typed, with the reader language order', async () => {
    const url = await requestFor('Nguyễn', 'vi')

    expect(url.pathname).toBe('/search')
    expect(url.search).toBe('?q=Nguy%E1%BB%85n&limit=5&language_priority=vi')
  })

  it('leaves language_priority out for both', async () => {
    const url = await requestFor('go', 'both')

    expect(url.search).toBe('?q=go&limit=5')
  })

  it.each([
    ['Nguyễn Văn', 'vi', '?q=Nguy%E1%BB%85n+V%C4%83n&limit=5&language_priority=vi'],
    ['c++', 'both', '?q=c%2B%2B&limit=5'],
    ['a&b', 'both', '?q=a%26b&limit=5'],
    ['#x', 'both', '?q=%23x&limit=5'],
  ] as const)('encodes %j into the exact request URL', async (q, priority, search) => {
    const url = await requestFor(q, priority)

    expect(url.origin + url.pathname + url.search).toBe(`https://api.example.com/search${search}`)
    expect(url.hash).toBe('')
    expect(url.searchParams.get('q')).toBe(q)
  })
})

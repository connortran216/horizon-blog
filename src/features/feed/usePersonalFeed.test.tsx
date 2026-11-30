// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  LanguagePriorityProvider,
  useLanguagePriority,
} from '../../context/LanguagePriorityContext'
import { ApiError } from '../../core/services/api.service'
import type { FeedKind, FeedPage } from './feed.types'
import { usePersonalFeed, type UsePersonalFeedOptions } from './usePersonalFeed'

const getFeed = vi.hoisted(() => vi.fn())

vi.mock('./feed.service', () => ({ getFeedService: () => ({ getFeed }) }))

type Feed = ReturnType<typeof usePersonalFeed>
let latest: Feed
let setPriority: ReturnType<typeof useLanguagePriority>['setPriority']

let options: UsePersonalFeedOptions

const Probe = () => {
  setPriority = useLanguagePriority().setPriority
  latest = usePersonalFeed(options)
  return null
}

const answer = (feed: FeedKind, title: string): FeedPage => ({
  posts: [{ id: '1', title } as FeedPage['posts'][number]],
  page: 1,
  limit: 10,
  total: 1,
  languagePriority: 'both',
  feed,
  personalized: true,
})

interface Deferred {
  resolve: (value: FeedPage) => void
  reject: (error: unknown) => void
  signal: AbortSignal | undefined
}

describe('usePersonalFeed', () => {
  let container: HTMLDivElement
  let root: Root
  let pending: Deferred[]

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    pending = []
    getFeed.mockReset().mockImplementation(
      (_kind: FeedKind, request: { signal?: AbortSignal }) =>
        new Promise<FeedPage>((resolve, reject) => {
          pending.push({ resolve, reject, signal: request.signal })
        }),
    )
    options = { feed: 'for-you', page: 1, limit: 10, enabled: true }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  const mount = () =>
    act(async () =>
      root.render(
        <LanguagePriorityProvider>
          <Probe />
        </LanguagePriorityProvider>,
      ),
    )
  const resolve = (index: number, value: FeedPage) => act(async () => pending[index].resolve(value))
  const reject = (index: number, error: unknown) => act(async () => pending[index].reject(error))

  it('does nothing for Latest', async () => {
    options = { ...options, feed: null }
    await mount()

    expect(getFeed).not.toHaveBeenCalled()
    expect(latest.loading).toBe(false)
    expect(latest.data).toBeNull()
  })

  it('waits for auth before asking', async () => {
    options = { ...options, enabled: false }
    await mount()

    expect(getFeed).not.toHaveBeenCalled()
    expect(latest.loading).toBe(true)

    options = { ...options, enabled: true }
    await mount()

    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(getFeed.mock.calls[0][0]).toBe('for-you')
    expect(getFeed.mock.calls[0][1]).toMatchObject({ page: 1, limit: 10, languagePriority: 'both' })
  })

  it('sends the reader language order, both included', async () => {
    window.localStorage.setItem('horizon_blog_language_priority', 'vi')
    await mount()

    expect(getFeed.mock.calls[0][1].languagePriority).toBe('vi')
  })

  it('aborts the previous request when the tab changes', async () => {
    await mount()
    options = { ...options, feed: 'following' }
    await mount()

    expect(getFeed).toHaveBeenCalledTimes(2)
    expect(pending[0].signal?.aborted).toBe(true)
    expect(pending[1].signal?.aborted).toBe(false)
  })

  it('ignores a late answer even when the request itself cannot be aborted', async () => {
    // An AbortController that never aborts: only the request counter can discard the stale answer.
    class NeverAborts {
      signal = { aborted: false } as AbortSignal
      abort() {}
    }
    vi.stubGlobal('AbortController', NeverAborts)
    try {
      await mount()
      options = { ...options, feed: 'following' }
      await mount()

      await resolve(1, answer('following', 'Following post'))
      await resolve(0, answer('for-you', 'Late For you post'))

      expect(latest.data?.feed).toBe('following')
      expect(latest.data?.posts[0].title).toBe('Following post')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('shows loading again when it comes back to a tab, not the old answer', async () => {
    await mount()
    await resolve(0, answer('for-you', 'First visit'))
    expect(latest.data?.posts[0].title).toBe('First visit')

    options = { ...options, feed: null }
    await mount()
    expect(latest.data).toBeNull()

    options = { ...options, feed: 'for-you' }
    await mount()

    expect(latest.loading).toBe(true)
    expect(latest.data).toBeNull()
    expect(getFeed).toHaveBeenCalledTimes(2)
  })

  it('drops the answer while it may not ask, and never shows one reader the list of another', async () => {
    options = { ...options, viewerId: 1 }
    await mount()
    await resolve(0, answer('for-you', "Viewer A's list"))

    options = { ...options, enabled: false }
    await mount()
    expect(latest.data).toBeNull()

    options = { ...options, enabled: true, viewerId: 2 }
    await mount()

    expect(latest.loading).toBe(true)
    expect(latest.data).toBeNull()
    expect(getFeed).toHaveBeenCalledTimes(2)
  })

  it('keys the answer by viewer even without a gap in between', async () => {
    options = { ...options, viewerId: 1 }
    await mount()
    await resolve(0, answer('for-you', "Viewer A's list"))

    options = { ...options, viewerId: 2 }
    await mount()

    expect(latest.data).toBeNull()
    expect(latest.loading).toBe(true)
  })

  it('clamps the page to the range the backend accepts', async () => {
    options = { ...options, page: 5_000_000 }
    await mount()

    expect(getFeed.mock.calls[0][1].page).toBe(1_000_000)
  })

  it('shows loading until the answer for the current key arrives', async () => {
    await mount()
    expect(latest.loading).toBe(true)

    await resolve(0, answer('for-you', 'Post'))
    expect(latest.loading).toBe(false)
    expect(latest.data?.posts[0].title).toBe('Post')

    options = { ...options, page: 2 }
    await mount()
    expect(latest.loading).toBe(true)
    expect(latest.data).toBeNull()
  })

  it('maps 429 to rate-limited with its wait and any other failure to error', async () => {
    await mount()
    await reject(0, new ApiError('Too many', 429, 5000))

    expect(latest.error).toEqual({ kind: 'rate-limited', retryAfterMs: 5000 })
    expect(latest.loading).toBe(false)

    await act(async () => latest.retry())
    await reject(1, new ApiError('Boom', 500))

    expect(latest.error).toEqual({ kind: 'error' })
  })

  it('reports a network failure as an error', async () => {
    await mount()
    await reject(0, new TypeError('Failed to fetch'))

    expect(latest.error).toEqual({ kind: 'error' })
  })

  it('settles 401 as a signed-out failure for the page to show a sign-in prompt', async () => {
    await mount()
    await reject(0, new ApiError('Unauthorized', 401))

    expect(latest.error).toEqual({ kind: 'signed-out' })
    expect(latest.loading).toBe(false)
  })

  it('does not treat an abort as an error', async () => {
    await mount()
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' })
    await reject(0, abort)

    expect(latest.error).toBeNull()
    expect(console.error).not.toHaveBeenCalled()
  })

  it('asks again after retry and after the preferences are saved', async () => {
    await mount()
    await resolve(0, answer('for-you', 'Before'))

    await act(async () => latest.refetch())

    expect(getFeed).toHaveBeenCalledTimes(2)
    await resolve(1, answer('for-you', 'After'))
    expect(latest.data?.posts[0].title).toBe('After')
  })

  it('asks once for page 1 when the language order changes on a later page', async () => {
    const onResetPage = vi.fn()
    options = { ...options, page: 3, onResetPage }
    await mount()
    getFeed.mockClear()

    await act(async () => setPriority('vi'))

    expect(onResetPage).toHaveBeenCalledTimes(1)
    expect(getFeed).not.toHaveBeenCalled()
  })

  it('writes nothing on Latest when the language order changes on a later page', async () => {
    const onResetPage = vi.fn()
    options = { ...options, feed: null, page: 3, onResetPage }
    await mount()

    await act(async () => setPriority('vi'))

    expect(onResetPage).not.toHaveBeenCalled()
    expect(getFeed).not.toHaveBeenCalled()
  })

  it('asks again when the language order changes on page 1', async () => {
    await mount()
    await act(async () => setPriority('en'))

    expect(getFeed).toHaveBeenCalledTimes(2)
    expect(getFeed.mock.calls[1][1].languagePriority).toBe('en')
  })

  it('aborts the request when it unmounts', async () => {
    await mount()
    act(() => root.unmount())

    expect(pending[0].signal?.aborted).toBe(true)
    root = createRoot(container)
  })
})

// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { LanguagePriorityProvider } from '../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../core/utils/language-priority'
import type { SiteSearchResult } from './search.types'
import { useSiteSearch } from './useSiteSearch'

const search = vi.fn()

vi.mock('./search.service', () => ({ getSearchService: () => ({ search }) }))

type Search = ReturnType<typeof useSiteSearch>
let latest: Search

const Probe = () => {
  latest = useSiteSearch()
  return null
}

const answer = (title: string): SiteSearchResult => ({
  posts: [{ id: '1', title } as SiteSearchResult['posts'][number]],
  postTotal: 1,
  authors: [],
  topics: [],
})

describe('useSiteSearch', () => {
  let container: HTMLDivElement
  let root: Root
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    search.mockReset()
    window.localStorage.clear()
    error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const mount = async () => {
    await act(async () =>
      root.render(
        <LanguagePriorityProvider>
          <Probe />
        </LanguagePriorityProvider>,
      ),
    )
  }
  const type = (value: string) => act(async () => latest.setInput(value))
  const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))
  const pending = () => new Promise<SiteSearchResult>(() => undefined)

  it('waits 300 ms after the last keystroke', async () => {
    search.mockResolvedValue(answer('Go'))
    await mount()

    await type('g')
    await type('go')
    await advance(299)
    expect(search).not.toHaveBeenCalled()
    expect(latest.loading).toBe(true)

    await type('gol')
    await advance(299)
    expect(search).not.toHaveBeenCalled()
    await advance(1)

    expect(search).toHaveBeenCalledTimes(1)
    expect(search.mock.calls[0][0]).toBe('gol')
    expect(latest.loading).toBe(false)
    expect(latest.result?.posts[0].title).toBe('Go')
  })

  it('sends nothing for fewer than 2 characters, blanks, undefined or null', async () => {
    search.mockResolvedValue(answer('x'))
    await mount()

    for (const value of ['', 'g', '   ', ' g ', 'undefined', 'null', 'Null']) {
      await type(value)
      await advance(2000)
    }

    expect(search).not.toHaveBeenCalled()
    expect(latest.loading).toBe(false)
    expect(latest.result).toBeNull()
  })

  it('sends the trimmed text and the reader language order', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    search.mockResolvedValue(answer('x'))
    await mount()

    await type('  Nguyễn ')
    await advance(300)

    expect(search).toHaveBeenCalledWith('Nguyễn', {
      languagePriority: 'vi',
      signal: expect.any(AbortSignal),
    })
  })

  it('aborts the previous request when the query changes', async () => {
    const signals: AbortSignal[] = []
    search.mockImplementation((_q: string, options: { signal: AbortSignal }) => {
      signals.push(options.signal)
      return pending()
    })
    await mount()

    await type('go')
    await advance(300)
    expect(signals[0].aborted).toBe(false)
    await type('gol')
    expect(signals[0].aborted).toBe(true)
    await advance(300)

    expect(signals).toHaveLength(2)
    expect(signals[1].aborted).toBe(false)
  })

  it('aborts and forgets the request when the text drops below 2 characters', async () => {
    let resolveFirst: (value: SiteSearchResult) => void = () => undefined
    let signal: AbortSignal | undefined
    search.mockImplementation((_q: string, options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise<SiteSearchResult>((resolve) => (resolveFirst = resolve))
    })
    await mount()

    await type('ab')
    await advance(300)
    await type('a')
    expect(signal?.aborted).toBe(true)
    await act(async () => resolveFirst(answer('late ab')))

    expect(latest.result).toBeNull()
    expect(latest.loading).toBe(false)
  })

  it('ignores a late answer for an older query', async () => {
    const resolvers: Array<(value: SiteSearchResult) => void> = []
    search.mockImplementation(
      () => new Promise<SiteSearchResult>((resolve) => resolvers.push(resolve)),
    )
    await mount()

    await type('go')
    await advance(300)
    await type('gol')
    await advance(300)
    await act(async () => resolvers[1](answer('newer')))
    await act(async () => resolvers[0](answer('older')))

    expect(latest.result?.posts[0].title).toBe('newer')
  })

  it('keeps the previous results while the next query loads, then replaces them', async () => {
    search.mockResolvedValueOnce(answer('first')).mockResolvedValueOnce(answer('second'))
    await mount()

    await type('go')
    await advance(300)
    await type('gol')

    expect(latest.loading).toBe(true)
    expect(latest.result?.posts[0].title).toBe('first')
    await advance(300)
    expect(latest.result?.posts[0].title).toBe('second')
  })

  it('treats an aborted request as no error and logs nothing', async () => {
    search.mockImplementation(
      (_q: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) =>
          options.signal.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          ),
        ),
    )
    await mount()

    await type('go')
    await advance(300)
    await type('gol')
    await advance(300)

    expect(latest.error).toBeNull()
    expect(latest.loading).toBe(true)
    act(() => root.unmount())
    expect(error).not.toHaveBeenCalled()
    root = createRoot(container)
  })

  it('aborts the request on unmount', async () => {
    let signal: AbortSignal | undefined
    search.mockImplementation((_q: string, options: { signal: AbortSignal }) => {
      signal = options.signal
      return pending()
    })
    await mount()

    await type('go')
    await advance(300)
    act(() => root.unmount())

    expect(signal?.aborted).toBe(true)
    root = createRoot(container)
  })

  it('keeps a 429 or a failure as an error and never retries on its own', async () => {
    search.mockRejectedValue(new ApiError('slow down', 429))
    await mount()

    await type('go')
    await advance(300)
    await advance(30000)

    expect(search).toHaveBeenCalledTimes(1)
    expect(latest.error).toBeInstanceOf(ApiError)
    expect(latest.loading).toBe(false)
    expect(latest.result).toBeNull()
  })

  it('retry repeats the last query at once', async () => {
    search.mockRejectedValueOnce(new ApiError('boom', 500)).mockResolvedValueOnce(answer('ok'))
    await mount()

    await type('go')
    await advance(300)
    expect(latest.error).not.toBeNull()
    await act(async () => latest.retry())
    await advance(0)

    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][0]).toBe('go')
    expect(latest.error).toBeNull()
    expect(latest.result?.posts[0].title).toBe('ok')
  })
})

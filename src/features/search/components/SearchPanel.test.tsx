// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import { ApiError } from '../../../core/services/api.service'
import theme from '../../../theme/horizon'
import type { SiteSearchResult } from '../search.types'
import SearchPanel from './SearchPanel'

const search = vi.fn()

vi.mock('../search.service', () => ({ getSearchService: () => ({ search }) }))

const result: SiteSearchResult = {
  posts: [
    {
      id: '1',
      title: 'Blog 1',
      author: { id: 7, username: 'Connor' },
    } as unknown as BlogPostSummary,
    {
      id: '2',
      title: 'Blog 2',
      author: { id: 7, username: 'Connor' },
    } as unknown as BlogPostSummary,
  ],
  postTotal: 2,
  authors: [{ id: 7, name: 'Connor Tran', postCount: 3, href: '/authors/connor-tran-abc' }],
  topics: [{ slug: 'ai', name: 'AI', postCount: 1, href: '/topics/ai' }],
}

const Where = () => {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}

describe('SearchPanel', () => {
  let container: HTMLDivElement
  let root: Root
  const onDone = vi.fn()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    search.mockReset()
    onDone.mockReset()
    window.localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() =>
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter>
            <SearchPanel onDone={onDone} />
            <Where />
          </MemoryRouter>
        </ChakraProvider>,
      ),
    )
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  const field = () => container.querySelector('input')!
  const live = () => container.querySelector('[role="status"]')!
  const where = () => container.querySelector('[data-testid="where"]')!.textContent
  const links = () => Array.from(container.querySelectorAll('a'))

  const type = async (value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(field(), value)
      field().dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))
  const press = (target: Element, key: string) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    })
  const settle = async (value = 'go') => {
    search.mockResolvedValue(result)
    await type(value)
    await advance(450)
  }

  it('labels the field and caps it at 100 characters', () => {
    const input = field()
    const label = container.querySelector(`label[for="${input.id}"]`)

    expect(label?.textContent).toContain('Search Horizon')
    expect(input.type).toBe('search')
    expect(input.maxLength).toBe(100)
    expect(input.placeholder).toBe('Search blogs, authors, topics')
    expect(input.getAttribute('autocomplete')).toBe('off')
  })

  it('renders the hint below 2 characters and requests nothing', async () => {
    expect(container.textContent).toContain(
      'Type at least 2 characters, or press Enter to search all blogs.',
    )
    await type('g')
    await advance(1000)

    expect(search).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Type at least 2 characters')
  })

  it('keeps the live region mounted and announces once per settled query', async () => {
    search.mockReturnValue(new Promise(() => undefined))
    const region = live()
    expect(region.textContent).toBe('')

    await type('go')
    expect(live()).toBe(region)
    expect(region.textContent).toBe('')

    await advance(450)
    expect(live()).toBe(region)
    expect(region.textContent).toBe('')
    expect(container.textContent).toContain('Searching...')

    search.mockResolvedValue(result)
    await type('goo')
    await advance(700) // the request for "go" was aborted, so the quiet time grew
    expect(live()).toBe(region)
    expect(region.textContent).toBe('2 blogs, 1 author and 1 topic found.')
    expect(region.getAttribute('aria-live')).toBe('polite')
  })

  it('announces nothing matching and failures through the same region', async () => {
    search.mockResolvedValue({ posts: [], postTotal: 0, authors: [], topics: [] })
    await type('zzz')
    await advance(450)
    expect(live().textContent).toBe('Nothing matches "zzz".')

    search.mockRejectedValue(new ApiError('boom', 500))
    await type('zzzz')
    await advance(450)
    expect(live().textContent).toBe("Search isn't available right now.")

    search.mockRejectedValue(new ApiError('slow', 429))
    await type('zzzzz')
    await advance(450)
    expect(live().textContent).toBe(
      'Too many searches in a short time. Wait a moment, then try again.',
    )
  })

  it('ignores Enter and the arrow keys while an IME composition is open', async () => {
    await settle('go')
    const compose = (key: string, init: KeyboardEventInit) =>
      act(() => {
        field().dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
        )
      })

    await compose('Enter', { isComposing: true })
    await compose('Enter', { keyCode: 229 })
    await compose('ArrowDown', { isComposing: true })
    await compose('ArrowDown', { keyCode: 229 })

    expect(where()).toBe('/')
    expect(onDone).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(links()[0])

    await compose('Enter', {})
    expect(where()).toBe('/blog?q=go')
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('Enter on an empty field goes to all blogs and closes, as the hint says', async () => {
    await press(field(), 'Enter')

    expect(where()).toBe('/blog')
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('Enter on a blank field goes to all blogs', async () => {
    await type('   ')
    await press(field(), 'Enter')

    expect(where()).toBe('/blog')
  })

  it('re-sends the same query from Try again on a 429, once the Retry-After delay has passed', async () => {
    search.mockRejectedValueOnce(new ApiError('slow', 429, 2000)).mockResolvedValueOnce(result)
    await type('go lang')
    await advance(450)
    expect(search).toHaveBeenCalledTimes(1)

    const button = () => container.querySelector('button')!
    expect(button().textContent).toBe('Try again')
    expect(button().disabled).toBe(true)
    await advance(1999)
    expect(button().disabled).toBe(true)
    expect(search).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(button().disabled).toBe(false)
    expect(search).toHaveBeenCalledTimes(1)

    await act(async () => button().click())
    await advance(0)

    expect(search).toHaveBeenCalledTimes(2)
    expect(search.mock.calls[1][0]).toBe('go lang')
    expect(live().textContent).toBe('2 blogs, 1 author and 1 topic found.')
  })

  it('shows nothing found, without a request, for the literal null', async () => {
    await type('null')
    await advance(1000)

    expect(search).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Nothing matches "null".')
  })

  it('Enter goes to the full blog search, closes the panel and sends no request itself', async () => {
    await type('  go lang  ')
    await press(field(), 'Enter')

    expect(where()).toBe('/blog?q=go+lang')
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('Enter works for a single character and does nothing for a blank field', async () => {
    await press(field(), 'Enter')
    await type('   ')
    await press(field(), 'Enter')
    expect(where()).toBe('/')
    expect(onDone).not.toHaveBeenCalled()

    await type('g')
    await press(field(), 'Enter')
    expect(where()).toBe('/blog?q=g')
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('moves focus through the results with the arrow keys, across groups', async () => {
    await settle()
    const anchors = links()
    expect(anchors.length).toBe(4)

    await press(field(), 'ArrowDown')
    expect(document.activeElement).toBe(anchors[0])
    await press(anchors[0], 'ArrowDown')
    expect(document.activeElement).toBe(anchors[1])
    await press(anchors[1], 'ArrowDown')
    expect(document.activeElement).toBe(anchors[2])
    await press(anchors[2], 'ArrowDown')
    expect(document.activeElement).toBe(anchors[3])
    await press(anchors[3], 'ArrowDown')
    expect(document.activeElement).toBe(anchors[3])
    await press(anchors[3], 'ArrowUp')
    expect(document.activeElement).toBe(anchors[2])
    act(() => anchors[0].focus())
    await press(anchors[0], 'ArrowUp')
    expect(document.activeElement).toBe(field())
  })

  it('leaves the arrow keys alone when there is no result to move to', async () => {
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      field().dispatchEvent(event)
    })

    expect(event.defaultPrevented).toBe(false)
  })

  it('calls onDone for a followed result', async () => {
    await settle()

    act(() => links()[0].click())

    expect(onDone).toHaveBeenCalledTimes(1)
  })
})

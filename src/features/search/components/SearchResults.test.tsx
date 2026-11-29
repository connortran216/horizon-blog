// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import { toPublicAuthorPath, toPublicPostPath } from '../../../core'
import theme from '../../../theme/horizon'
import type { SearchStatus } from '../search.logic'
import type { SiteSearchResult } from '../search.types'
import SearchResults from './SearchResults'

const post = (id: number, over: Partial<BlogPostSummary> = {}) =>
  ({
    id: String(id),
    title: `Blog ${id}`,
    author: { id: 7, username: 'Connor' },
    topic: { id: 2, slug: 'ai', name: 'AI' },
    language: 'vi',
    ...over,
  }) as unknown as BlogPostSummary

const full: SiteSearchResult = {
  posts: [post(1), post(2)],
  postTotal: 2,
  authors: [
    { id: 7, name: 'Connor Tran', postCount: 3, href: toPublicAuthorPath(7, 'Connor Tran') },
  ],
  topics: [{ slug: 'ai', name: 'AI', postCount: 1, href: '/topics/ai' }],
}

describe('SearchResults', () => {
  let container: HTMLDivElement
  let root: Root
  const onDone = vi.fn()
  const onRetry = vi.fn()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    onDone.mockReset()
    onRetry.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const show = (
    status: SearchStatus,
    result: SiteSearchResult | null,
    query = 'go',
    retryAfterMs?: number,
  ): HTMLDivElement => {
    act(() =>
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter>
            <SearchResults
              status={status}
              result={result}
              query={query}
              retryAfterMs={retryAfterMs}
              onRetry={onRetry}
              onDone={onDone}
            />
          </MemoryRouter>
        </ChakraProvider>,
      ),
    )
    return container
  }

  const hrefs = () =>
    Array.from(container.querySelectorAll('a')).map((anchor) => anchor.getAttribute('href'))
  const headings = () => Array.from(container.querySelectorAll('h2')).map((h) => h.textContent)

  it('renders the three groups with their links', () => {
    show('results', full)

    expect(headings()).toEqual(['Blogs', 'Authors', 'Topics'])
    expect(hrefs()).toEqual([
      toPublicPostPath(1),
      toPublicPostPath(2),
      toPublicAuthorPath(7, 'Connor Tran'),
      '/topics/ai',
    ])
    expect(container.textContent).toContain('3 blogs')
    expect(container.textContent).toContain('1 blog')
    const lists = container.querySelectorAll('ul')
    expect(lists).toHaveLength(3)
  })

  it('names each author and topic link by its name', () => {
    show('results', full)

    const anchors = Array.from(container.querySelectorAll('a'))
    expect(anchors[2].textContent).toContain('Connor Tran')
    expect(anchors[3].textContent).toBe('AI')
    expect(container.querySelector('[aria-label]')).toBeNull()
  })

  it('hides an empty group', () => {
    show('results', { ...full, authors: [], topics: [] })

    expect(headings()).toEqual(['Blogs'])
    expect(container.textContent).not.toContain('Authors')
  })

  it("shows a post's language and topic only when present", () => {
    show('results', {
      ...full,
      posts: [post(1), post(2, { topic: null, language: null })],
    })

    const rows = container.querySelectorAll('li')
    expect(rows[0].textContent).toContain('Connor')
    expect(rows[0].textContent).toContain('Vietnamese')
    expect(rows[0].textContent).toContain('AI')
    expect(rows[1].textContent).toBe('Blog 2Connor')
    expect(container.textContent).not.toMatch(/null|undefined/)
  })

  it('shows See all when more blogs exist', () => {
    show('results', { ...full, postTotal: 9 }, 'go')

    const seeAll = Array.from(container.querySelectorAll('a')).find((a) =>
      a.textContent?.startsWith('See all'),
    )
    expect(seeAll?.textContent).toBe('See all 9 blogs for "go"')
    expect(seeAll?.getAttribute('href')).toBe('/blog?q=go')
  })

  it('does not show See all when every blog is listed', () => {
    show('results', full)

    expect(container.textContent).not.toContain('See all')
  })

  it('encodes the query in See all and the empty line', () => {
    show('results', { ...full, postTotal: 9 }, 'c# & go')
    expect(hrefs()).toContain('/blog?q=c%23+%26+go')

    show('empty', { posts: [], postTotal: 0, authors: [], topics: [] }, 'c# & go')
    expect(hrefs()).toEqual(['/blog?q=c%23+%26+go'])
  })

  it('shows the no-results line with a link to search all blogs', () => {
    show('empty', { posts: [], postTotal: 0, authors: [], topics: [] }, 'zzz')

    expect(container.textContent).toContain('Nothing matches "zzz".')
    const link = container.querySelector('a')
    expect(link?.textContent).toBe('Search all blogs for "zzz"')
    expect(link?.getAttribute('href')).toBe('/blog?q=zzz')
  })

  describe('rate limited', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('shows the message and a Try again control that waits for the Retry-After delay', () => {
      show('rate-limited', null, 'go', 3000)

      expect(container.textContent).toContain(
        'Too many searches in a short time. Wait a moment, then try again.',
      )
      const button = container.querySelector('button')!
      expect(button.textContent).toBe('Try again')
      expect(button.disabled).toBe(true)

      act(() => button.click())
      expect(onRetry).not.toHaveBeenCalled()

      act(() => vi.advanceTimersByTime(2999))
      expect(container.querySelector('button')!.disabled).toBe(true)
      act(() => vi.advanceTimersByTime(1))
      expect(container.querySelector('button')!.disabled).toBe(false)

      act(() => container.querySelector('button')!.click())
      expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('waits 1 s when the server gave no Retry-After', () => {
      show('rate-limited', null)

      act(() => vi.advanceTimersByTime(999))
      expect(container.querySelector('button')!.disabled).toBe(true)
      act(() => vi.advanceTimersByTime(1))
      expect(container.querySelector('button')!.disabled).toBe(false)
    })
  })

  it('shows the error with Try again', () => {
    show('error', null)

    expect(container.textContent).toContain("Search isn't available right now.")
    const button = container.querySelector('button')!
    expect(button.textContent).toBe('Try again')
    expect(button.getAttribute('aria-label')).toBe('Try again')
    act(() => button.click())
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows the hint below 2 characters', () => {
    show('hint', null)

    expect(container.textContent).toBe(
      'Type at least 2 characters, or press Enter to search all blogs.',
    )
  })

  it('shows Searching... and dims the previous results while loading', () => {
    show('loading', full)

    expect(container.textContent).toContain('Searching...')
    expect(headings()).toEqual(['Blogs', 'Authors', 'Topics'])
    const dimmed = container.querySelector('[aria-busy="true"]') as HTMLElement
    expect(dimmed).not.toBeNull()
    expect(getComputedStyle(dimmed).opacity).toBe('0.6')
  })

  it('reserves room while the first answer loads', () => {
    show('loading', null)

    expect(container.textContent).toBe('Searching...')
    const box = container.querySelector('[aria-busy="true"]') as HTMLElement
    expect(getComputedStyle(box).minHeight).not.toBe('')
  })

  it('gives every link a 44px target', () => {
    show('results', { ...full, postTotal: 9 })

    const anchors = Array.from(container.querySelectorAll('a'))
    expect(anchors.length).toBeGreaterThan(0)
    for (const anchor of anchors) {
      expect(getComputedStyle(anchor).minHeight).toBe('44px')
    }
  })

  it('puts See all inside the Blogs section, so it is read with that heading', () => {
    show('results', { ...full, postTotal: 9 })

    const seeAll = Array.from(container.querySelectorAll('a')).find((a) =>
      a.textContent?.startsWith('See all'),
    )!
    expect(seeAll.closest('section')?.querySelector('h2')?.textContent).toBe('Blogs')
  })

  it('hides See all while a new query loads, because it would name the old query', () => {
    show('loading', { ...full, postTotal: 9 }, 'old')

    expect(container.textContent).not.toContain('See all')
    expect(hrefs()).not.toContain('/blog?q=old')
    expect(headings()).toEqual(['Blogs', 'Authors', 'Topics'])
  })

  describe('modified clicks', () => {
    const click = (init: MouseEventInit) => {
      const anchor = container.querySelector('a')!
      anchor.addEventListener('click', (event) => event.preventDefault())
      act(() => {
        anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }))
      })
    }

    it.each([
      ['Cmd', { metaKey: true }],
      ['Ctrl', { ctrlKey: true }],
      ['Shift', { shiftKey: true }],
      ['Alt', { altKey: true }],
      ['middle button', { button: 1 }],
    ])('does not close the panel on %s-click', (_name, init) => {
      show('results', full)

      click(init)

      expect(onDone).not.toHaveBeenCalled()
    })

    it('closes the panel on a plain primary click', () => {
      show('results', full)

      click({ button: 0 })

      expect(onDone).toHaveBeenCalledTimes(1)
    })
  })

  it('tells the panel when a link was followed', () => {
    show('results', full)

    act(() => container.querySelector('a')!.click())

    expect(onDone).toHaveBeenCalledTimes(1)
  })
})

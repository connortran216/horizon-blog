// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../../core/utils/language-priority'
import theme from '../../../theme/horizon'
import MostReadSection from './MostReadSection'

const getMostReadPosts = vi.fn()

// A view count: the word "view(s/ed)", or a number (with , . and a k suffix)
// directly before read/reads/readers. "4 min read" and "Most read" are copy.
const VIEW_COUNT = /\bviews?\b|\bviewed\b|\d[\d.,]*\s*k?\s*(?:reads?|readers?)\b/i

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => ({ getMostReadPosts }) }
})

vi.mock('../../media/useResolvedCoverImage', () => ({
  useResolvedCoverMedia: () => undefined,
}))

const post = (id: number): BlogPostSummary => ({
  id: String(id),
  title: `Most read blog ${id}`,
  excerpt: `Excerpt for blog ${id}`,
  author: { id: 7, username: 'Author' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  readingTime: 4,
  tags: ['performance'],
  featuredImage: undefined,
  status: 'published',
  slug: String(id),
  publishedAt: null,
  series: null,
})

const posts = (count: number) => Array.from({ length: count }, (_, i) => post(i + 1))

describe('MostReadSection', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    getMostReadPosts.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  // ChakraProvider always leaves its own hidden env marker; that is not content.
  const rendered = () =>
    container.innerHTML.replace('<span id="__chakra_env" hidden=""></span>', '')

  const mount = async () => {
    await act(async () => {
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter>
            <MostReadSection />
          </MemoryRouter>
        </ChakraProvider>,
      )
    })
  }

  it('renders six cards in the returned order with No. 1..No. 6', async () => {
    // Deliberately not sorted by id: the order the backend sent is the ranking.
    const ranked = [4, 2, 6, 1, 5, 3].map(post)
    getMostReadPosts.mockResolvedValue(ranked)

    await mount()

    const section = container.querySelector('section[aria-labelledby="home-most-read-heading"]')
    expect(section).not.toBeNull()
    expect(container.querySelector('h2#home-most-read-heading')?.textContent).toBe(
      'What readers are reading this week',
    )
    expect(section?.textContent).toContain('Most read')
    const cards = Array.from(section!.querySelectorAll('article'))
    expect(cards.map((card) => card.querySelector('h3')?.textContent)).toEqual(
      ranked.map((item) => item.title),
    )
    cards.forEach((card, index) => expect(card.textContent).toContain(`No. ${index + 1}`))
  })

  it('renders a shorter list of three', async () => {
    getMostReadPosts.mockResolvedValue(posts(3))

    await mount()

    expect(container.querySelectorAll('article')).toHaveLength(3)
    expect(container.textContent).toContain('No. 3')
    expect(container.textContent).not.toContain('No. 4')
  })

  it('renders nothing for an empty list', async () => {
    getMostReadPosts.mockResolvedValue([])

    await mount()

    expect(rendered()).toBe('')
  })

  it('renders nothing while the request is still pending', async () => {
    getMostReadPosts.mockReturnValue(new Promise(() => undefined))

    await mount()

    expect(rendered()).toBe('')
  })

  it('renders nothing when the request rejects', async () => {
    getMostReadPosts.mockRejectedValue(new Error('boom'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await mount()

    expect(rendered()).toBe('')
    error.mockRestore()
  })

  it('shows no view count', async () => {
    getMostReadPosts.mockResolvedValue(
      posts(6).map((item) => ({ ...item, view_count: 4321, views: 4321 })),
    )

    await mount()

    const text = container.textContent ?? ''
    expect(text).not.toMatch(VIEW_COUNT)
    expect(text).not.toMatch(/4321/)
    expect(container.innerHTML).not.toMatch(/4321/)
  })

  it.each(['1 read', '12 readers', '1,234 views', '1.2k reads'])(
    'the view-count check catches "%s"',
    (count) => expect(count).toMatch(VIEW_COUNT),
  )

  it.each(['4 min read', 'Most read', 'No. 1'])('the view-count check allows "%s"', (copy) =>
    expect(copy).not.toMatch(VIEW_COUNT),
  )

  it('gives no card a view-transition-name', async () => {
    getMostReadPosts.mockResolvedValue(posts(6))

    await mount()

    const styles = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent)
      .join('\n')
    expect(styles).not.toMatch(/view-transition-name:\s*post-cover/)
  })

  it('ignores an answer that arrives after unmount', async () => {
    let resolve: (value: BlogPostSummary[]) => void = () => undefined
    getMostReadPosts.mockReturnValue(new Promise((r) => (resolve = r)))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await mount()
    act(() => root.unmount())
    await act(async () => resolve(posts(3)))

    expect(rendered()).toBe('')
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
    root = createRoot(container)
  })

  it('never sends a language preference', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    getMostReadPosts.mockResolvedValue(posts(3))

    await act(async () => {
      root.render(
        <ChakraProvider theme={theme}>
          <LanguagePriorityProvider>
            <MemoryRouter>
              <MostReadSection />
            </MemoryRouter>
          </LanguagePriorityProvider>
        </ChakraProvider>,
      )
    })

    expect(getMostReadPosts).toHaveBeenCalled()
    for (const args of getMostReadPosts.mock.calls) {
      expect(args.filter((arg) => typeof arg === 'string')).toEqual([])
      expect(Object.keys((args[1] ?? {}) as object)).not.toContain('languagePriority')
    }
    window.localStorage.clear()
  })
})

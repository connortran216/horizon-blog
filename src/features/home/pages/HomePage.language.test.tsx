// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import { AuthProvider } from '../../../context/AuthContext'
import {
  LanguagePriorityProvider,
  useLanguagePriority,
} from '../../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../../core/utils/language-priority'
import theme from '../../../theme/horizon'
import HomePage from './HomePage'

const getPublishedArchivePosts = vi.fn()
const getMostReadPosts = vi.fn()

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return {
    ...actual,
    getBlogService: () => ({
      getPublishedArchivePosts,
      getMostReadPosts,
      getPublicTopics: async () => [],
    }),
  }
})

vi.mock('../../media/useResolvedCoverImage', () => ({
  useResolvedCoverMedia: () => undefined,
}))

vi.mock('../../series/components/SeriesShelf', () => ({ default: () => null }))

vi.mock('../../../design-system', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../design-system')>()
  return {
    ...actual,
    // The synapse canvas needs layout APIs jsdom lacks; the page around it is what is tested.
    SynapseField: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
  }
})

const post = (id: number, language: 'en' | 'vi' | null): BlogPostSummary => ({
  id: String(id),
  title: `Blog ${id}`,
  excerpt: `Excerpt ${id}`,
  author: { id: 7, username: 'Author' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  readingTime: 4,
  tags: [],
  featuredImage: undefined,
  status: 'published',
  slug: String(id),
  publishedAt: null,
  series: null,
  language,
})

const page = (posts: BlogPostSummary[], languagePriority?: 'both' | 'en' | 'vi') => ({
  posts,
  page: 1,
  limit: 10,
  total: posts.length,
  grouped: true,
  ...(languagePriority ? { languagePriority } : {}),
})

let setPriority: ReturnType<typeof useLanguagePriority>['setPriority']
const Capture = () => {
  setPriority = useLanguagePriority().setPriority
  return null
}

describe('Home and the language order', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    getPublishedArchivePosts.mockReset()
    getMostReadPosts.mockReset().mockResolvedValue([])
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

  const mount = async () => {
    await act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <AuthProvider>
            <LanguagePriorityProvider>
              <Capture />
              <MemoryRouter>
                <HomePage />
              </MemoryRouter>
            </LanguagePriorityProvider>
          </AuthProvider>
        </ChakraProvider>,
      ),
    )
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }
  }

  it('asks for the latest list with the preference', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    getPublishedArchivePosts.mockResolvedValue(page([post(1, 'vi'), post(2, 'vi')], 'vi'))

    await mount()

    expect(getPublishedArchivePosts).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      languagePriority: 'vi',
    })

    getPublishedArchivePosts.mockClear()
    await act(async () => setPriority('en'))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(getPublishedArchivePosts).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      languagePriority: 'en',
    })
  })

  it('shows the notice when nothing is in the preferred language', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'en')
    getPublishedArchivePosts.mockResolvedValue(
      page([post(1, 'vi'), post(2, 'vi'), post(3, null)], 'en'),
    )

    await mount()

    expect(container.querySelector('[data-language-notice]')?.textContent).toBe(
      'No blogs in English yet, so every language is shown.',
    )
    expect(container.querySelector('[data-language-divider]')).toBeNull()
  })

  it('keeps the notice region mounted and changes only its text', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'both')
    getPublishedArchivePosts.mockResolvedValue(page([post(1, 'vi'), post(2, 'vi')], 'both'))
    await mount()
    const region = container.querySelector('[role="status"]')
    expect(region).not.toBeNull()
    expect(region?.textContent).toBe('')

    getPublishedArchivePosts.mockResolvedValue(page([post(1, 'vi'), post(2, 'vi')], 'en'))
    await act(async () => setPriority('en'))
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }

    expect(container.querySelector('[role="status"]')).toBe(region)
    expect(region?.textContent).toBe('No blogs in English yet, so every language is shown.')
  })

  it('puts the divider inside Keep reading', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'en')
    getPublishedArchivePosts.mockResolvedValue(
      page([post(1, 'en'), post(2, 'vi'), post(3, 'vi'), post(4, null)], 'en'),
    )

    await mount()

    const section = container.querySelector('section[aria-labelledby="home-latest-heading"]')!
    const divider = container.querySelector('[data-language-divider]')!
    expect(section.contains(divider)).toBe(true)
    expect(divider.textContent).toContain('English blogs come first. The rest follow.')
    // The divider precedes every card of the other languages.
    const cards = Array.from(section.querySelectorAll('a[href]')).filter((a) =>
      /Blog \d/.test(a.textContent ?? ''),
    )
    expect(cards.length).toBeGreaterThan(0)
    for (const card of cards) {
      expect(divider.compareDocumentPosition(card) & 4).toBe(4)
    }
  })

  it('splits Keep reading in two when the divider falls inside the grid', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    getPublishedArchivePosts.mockResolvedValue(
      page([post(1, 'vi'), post(2, 'vi'), post(3, 'vi'), post(4, 'en'), post(5, 'en')], 'vi'),
    )

    await mount()

    const section = container.querySelector('section[aria-labelledby="home-latest-heading"]')!
    const divider = container.querySelector('[data-language-divider]')!
    const text = (n: Element) => n.textContent ?? ''
    const before = Array.from(section.querySelectorAll('a')).filter(
      (a) => /Blog [23]/.test(text(a)) && (divider.compareDocumentPosition(a) & 2) === 2,
    )
    const after = Array.from(section.querySelectorAll('a')).filter(
      (a) => /Blog [45]/.test(text(a)) && (divider.compareDocumentPosition(a) & 4) === 4,
    )
    expect(before.length).toBeGreaterThan(0)
    expect(after.length).toBeGreaterThan(0)
  })

  it('shows the error with a retry when the latest list fails', async () => {
    getPublishedArchivePosts.mockRejectedValue(new Error('network down'))

    await mount()

    expect(container.textContent).toContain('The latest writing could not load right now.')
    const retry = Array.from(container.querySelectorAll('button')).find((button) =>
      /Try to load the latest writing again/.test(button.textContent ?? ''),
    )
    expect(retry).toBeDefined()
    expect(container.querySelector('[data-language-divider]')).toBeNull()

    getPublishedArchivePosts.mockReset().mockResolvedValue(page([post(1, 'en')], 'both'))
    await act(async () => retry!.click())
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(container.textContent).toContain('Blog 1')
  })
})

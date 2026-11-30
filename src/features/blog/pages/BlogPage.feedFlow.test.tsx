// @vitest-environment jsdom

/**
 * /blog with the feed tabs, through the real hooks: what is requested, what is written to the URL,
 * and in which order. The two services are mocked at their boundaries.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { ApiError } from '../../../core/services/api.service'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../../core/utils/language-priority'
import theme from '../../../theme/horizon'
import BlogPage from './BlogPage'

const auth = vi.hoisted(() => ({ status: 'authenticated' }))
const service = vi.hoisted(() => ({
  getPublishedArchivePosts: vi.fn(),
  getPopularTags: vi.fn(),
}))
const getFeed = vi.hoisted(() => vi.fn())

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ status: auth.status }) }))
vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => service }
})
vi.mock('../../feed/feed.service', () => ({ getFeedService: () => ({ getFeed }) }))
vi.mock('../../topics/usePublicTopics', () => ({
  usePublicTopics: () => [],
  usePublicTopicsState: () => ({ topics: [], settled: true }),
}))
vi.mock('../../series/components/SeriesShelf', () => ({ default: () => null }))

const summary = (id: number, language: 'en' | 'vi' | null = 'vi') => ({
  id: String(id),
  title: `Post ${id}`,
  excerpt: `Excerpt ${id}`,
  author: { id: 1, username: 'Connor Tran' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  tags: [],
  status: 'published',
  slug: String(id),
  language,
})

const feedAnswer = (over: Record<string, unknown> = {}) => ({
  posts: [summary(1), summary(2)],
  page: 1,
  limit: 10,
  total: 2,
  languagePriority: 'both',
  feed: 'for-you',
  personalized: true,
  ...over,
})

let container: HTMLDivElement
let root: Root
let search = ''
let navigationType = ''
let routeState: unknown

const Where = () => {
  const location = useLocation()
  search = location.search
  routeState = location.state
  navigationType = useNavigationType()
  return null
}

const settle = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const open = async (path: string) => {
  await act(async () => {
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <MemoryRouter initialEntries={['/', path]} initialIndex={1}>
            <Where />
            <BlogPage />
          </MemoryRouter>
        </LanguagePriorityProvider>
      </ChakraProvider>,
    )
  })
  await settle()
}

const tabs = () => Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]'))

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
  auth.status = 'authenticated'
  service.getPublishedArchivePosts.mockReset().mockResolvedValue({
    posts: [summary(41)],
    page: 1,
    limit: 10,
    total: 1,
    languagePriority: 'both',
    grouped: true,
  })
  service.getPopularTags.mockReset().mockResolvedValue([])
  getFeed.mockReset().mockResolvedValue(feedAnswer())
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

describe('BlogPage feed flow', () => {
  it("sends today's two Latest requests and no feed request to a signed-in reader on Latest", async () => {
    await open('/blog')

    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(service.getPopularTags).toHaveBeenCalledTimes(1)
    expect(getFeed).not.toHaveBeenCalled()
    expect(tabs().map((tab) => tab.textContent)).toEqual(['Latest', 'For you', 'Following'])
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
  })

  it('shows no tabs to a guest and calls no feed route', async () => {
    auth.status = 'unauthenticated'
    await open('/blog')

    expect(tabs()).toHaveLength(0)
    expect(getFeed).not.toHaveBeenCalled()
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
  })

  it("removes a guest's feed with replace and asks for Latest once", async () => {
    auth.status = 'unauthenticated'
    await open('/blog?feed=for-you')

    expect(search).toBe('')
    expect(navigationType).toBe('REPLACE')
    expect(getFeed).not.toHaveBeenCalled()
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
  })

  it("keeps a guest's filters and asks for the filtered Latest once", async () => {
    auth.status = 'unauthenticated'
    await open('/blog?feed=for-you&topic=ai&page=2')

    expect(search).toBe('?topic=ai&page=2')
    expect(getFeed).not.toHaveBeenCalled()
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(service.getPublishedArchivePosts).toHaveBeenCalledWith(
      expect.objectContaining({ topic: 'ai', page: 2 }),
    )
  })

  it('asks for nothing while the session loads and the URL carries a feed', async () => {
    auth.status = 'loading'
    await open('/blog?feed=for-you')

    expect(getFeed).not.toHaveBeenCalled()
    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()
    expect(search).toBe('?feed=for-you')
    expect(tabs()).toHaveLength(0)
  })

  it('asks the feed once, with page, limit and language_priority, and never Latest', async () => {
    await open('/blog?feed=following')

    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(getFeed.mock.calls[0][0]).toBe('following')
    expect(getFeed.mock.calls[0][1]).toMatchObject({ page: 1, limit: 10, languagePriority: 'both' })
    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()
    expect(service.getPopularTags).not.toHaveBeenCalled()
    expect(tabs()[2].getAttribute('aria-selected')).toBe('true')
  })

  it('removes the filters and the page from a personal tab before asking, once', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    await open('/blog?feed=following&topic=ai&q=go&tags=a&language=en&sort=most_read&page=3')

    expect(search).toBe('?feed=following')
    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(getFeed.mock.calls[0][1]).toMatchObject({ page: 1, languagePriority: 'vi' })
    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()
  })

  it('removes an invalid feed and asks for Latest once', async () => {
    await open('/blog?feed=garbage&topic=ai')

    expect(search).toBe('?topic=ai')
    expect(navigationType).toBe('REPLACE')
    expect(getFeed).not.toHaveBeenCalled()
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
  })

  it('pushes the new feed on a tab change, without page, and swaps the list', async () => {
    await open('/blog?page=2&topic=ai')
    getFeed.mockClear()
    service.getPublishedArchivePosts.mockClear()

    await act(async () => tabs()[1].click())
    await settle()

    expect(search).toBe('?feed=for-you')
    expect(navigationType).toBe('PUSH')
    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Post 1')
    expect(container.textContent).not.toContain('Any topic')

    await act(async () => tabs()[0].click())
    await settle()

    expect(search).toBe('')
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
  })

  const signInLink = () =>
    Array.from(container.querySelectorAll('a')).find((link) => link.textContent === 'Sign in')

  it('shows a sign-in prompt with the return path when the session ends mid-view (401)', async () => {
    getFeed.mockRejectedValue(new ApiError('Unauthorized', 401))
    await open('/blog?feed=for-you&page=2')

    expect(container.textContent).toContain('Sign in again to see this list.')
    expect(signInLink()?.getAttribute('href')).toBe('/login')
    expect(search).toBe('?feed=for-you&page=2')
    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()

    await act(async () => signInLink()!.click())
    expect(routeState).toEqual({ from: '/blog?feed=for-you&page=2' })
  })

  it('keeps the prompt, not Latest, when the auth context goes to guest with the 401', async () => {
    getFeed.mockImplementation(async () => {
      auth.status = 'unauthenticated'
      throw new ApiError('Unauthorized', 401)
    })
    await open('/blog?feed=following')

    expect(container.textContent).toContain('Sign in again to see this list.')
    expect(search).toBe('?feed=following')
    expect(tabs()).toHaveLength(0)
    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()
    await act(async () => signInLink()!.click())
    expect(routeState).toEqual({ from: '/blog?feed=following' })
  })

  it('draws one tabpanel around the list, labelled by the selected tab, for a signed-in reader', async () => {
    await open('/blog?feed=following')

    const panel = container.querySelector('[role="tabpanel"]')!
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[2].id)
    expect(panel.textContent).toContain('Post 1')
    expect(tabs()[2].getAttribute('aria-controls')).toBe(panel.id)
  })

  it('draws no panel for a guest', async () => {
    auth.status = 'unauthenticated'
    await open('/blog')

    expect(container.querySelector('[role="tabpanel"]')).toBeNull()
  })

  it('replaces the history entry for the arrow keys and pushes for a click', async () => {
    await open('/blog')
    await act(async () => {
      tabs()[0].focus()
      tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
    await settle()

    expect(search).toBe('?feed=for-you')
    expect(navigationType).toBe('REPLACE')

    await act(async () => tabs()[2].click())
    await settle()

    expect(search).toBe('?feed=following')
    expect(navigationType).toBe('PUSH')
  })

  it('does not ask for the popular tags again when it comes back to Latest', async () => {
    await open('/blog')
    await act(async () => tabs()[1].click())
    await settle()
    await act(async () => tabs()[0].click())
    await settle()

    expect(service.getPopularTags).toHaveBeenCalledTimes(1)
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(2)
  })

  it('offers page 1 when a stale link points past the end of a personal list', async () => {
    getFeed.mockResolvedValue(feedAnswer({ page: 9, posts: [], total: 25 }))
    await open('/blog?feed=for-you&page=9')

    expect(getFeed.mock.calls[0][1].page).toBe(9)
    expect(container.textContent).toContain('No blogs on this page yet.')
    const button = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === 'Go to page 1',
    )!
    await act(async () => button.click())
    await settle()

    expect(search).toBe('?feed=for-you')
    expect(getFeed.mock.calls[getFeed.mock.calls.length - 1][1].page).toBe(1)
  })

  it('clamps a huge page before it asks', async () => {
    await open('/blog?feed=for-you&page=99999999')

    expect(getFeed.mock.calls[0][1].page).toBe(1_000_000)
  })

  it('shows a retry on failure and asks again when pressed, with tabs still there', async () => {
    getFeed.mockRejectedValueOnce(new ApiError('boom', 500))
    await open('/blog?feed=for-you')

    expect(container.textContent).toContain('We could not load this list.')
    expect(tabs()).toHaveLength(3)

    const retry = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Try to load this list again'),
    )!
    await act(async () => retry.click())
    await settle()

    expect(getFeed).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain('Post 1')
  })

  it('asks again with the new order when the language order changes', async () => {
    await open('/blog?feed=for-you')
    await act(async () => {
      window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'en')
      window.dispatchEvent(
        new StorageEvent('storage', { key: LANGUAGE_PRIORITY_STORAGE_KEY, newValue: 'en' }),
      )
    })
    await settle()

    expect(getFeed).toHaveBeenCalledTimes(2)
    expect(getFeed.mock.calls[1][1].languagePriority).toBe('en')
  })

  it('returns to page 1 once when the language order changes on a later page', async () => {
    getFeed.mockResolvedValue(feedAnswer({ page: 3, total: 40 }))
    await open('/blog?feed=for-you&page=3')
    getFeed.mockClear()
    await act(async () => {
      window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
      window.dispatchEvent(
        new StorageEvent('storage', { key: LANGUAGE_PRIORITY_STORAGE_KEY, newValue: 'vi' }),
      )
    })
    await settle()

    expect(search).toBe('?feed=for-you')
    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(getFeed.mock.calls[0][1]).toMatchObject({ page: 1, languagePriority: 'vi' })
  })

  it('offers Choose topics above the plain list of an unpersonalised For you', async () => {
    getFeed.mockResolvedValue(feedAnswer({ personalized: false }))
    await open('/blog?feed=for-you')

    expect(container.textContent).toContain('Choose topics you like')
    expect(
      Array.from(container.querySelectorAll('button')).some(
        (b) => b.textContent === 'Choose topics',
      ),
    ).toBe(true)
  })
})

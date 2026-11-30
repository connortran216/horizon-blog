// @vitest-environment jsdom

/**
 * Home with the feed tabs, through the real hooks. The Signature and the grid read from the chosen
 * feed on a personal tab, and Latest's request stands down. Services are mocked at their boundary.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { ApiError } from '../../../core/services/api.service'
import theme from '../../../theme/horizon'
import HomePage from './HomePage'

const auth = vi.hoisted(() => ({ status: 'authenticated' }))
const getPublishedArchivePosts = vi.hoisted(() => vi.fn())
const getMostReadPosts = vi.hoisted(() => vi.fn())
const getFeed = vi.hoisted(() => vi.fn())

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ status: auth.status, user: null }),
}))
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
vi.mock('../../feed/feed.service', () => ({ getFeedService: () => ({ getFeed }) }))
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

const post = (id: number, language: 'en' | 'vi' | null = 'vi'): BlogPostSummary => ({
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

const latestPage = {
  posts: [post(41), post(42), post(43)],
  page: 1,
  limit: 10,
  total: 3,
  grouped: true,
  languagePriority: 'both',
}

const feedPage = (over: Record<string, unknown> = {}) => ({
  posts: [post(1), post(2), post(3)],
  page: 1,
  limit: 10,
  total: 3,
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

const open = async (path = '/') => {
  await act(async () =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <MemoryRouter initialEntries={['/other', path]} initialIndex={1}>
            <Where />
            <HomePage />
          </MemoryRouter>
        </LanguagePriorityProvider>
      </ChakraProvider>,
    ),
  )
  await settle()
}

const tabs = () => Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]'))
const link = (text: string) =>
  Array.from(container.querySelectorAll('a')).find((item) => item.textContent === text)

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
  auth.status = 'authenticated'
  getPublishedArchivePosts.mockReset().mockResolvedValue(latestPage)
  getMostReadPosts.mockReset().mockResolvedValue([])
  getFeed.mockReset().mockResolvedValue(feedPage())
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

describe('Home feed tabs', () => {
  it("shows no tabs to a guest and keeps today's list", async () => {
    auth.status = 'unauthenticated'
    await open()

    expect(tabs()).toHaveLength(0)
    expect(getFeed).not.toHaveBeenCalled()
    expect(getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(getPublishedArchivePosts).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      languagePriority: 'both',
    })
    expect(container.textContent).toContain('Blog 41')
    expect(container.textContent).toContain('Keep reading beyond the latest post')
    expect(link('See all blogs')?.getAttribute('href')).toBe('/blog')
  })

  it("removes a guest's feed with replace and asks for Latest once", async () => {
    auth.status = 'unauthenticated'
    await open('/?feed=following')

    expect(search).toBe('')
    expect(navigationType).toBe('REPLACE')
    expect(getFeed).not.toHaveBeenCalled()
    expect(getPublishedArchivePosts).toHaveBeenCalledTimes(1)
  })

  it('shows three tabs to a signed-in reader, Latest selected, and asks for Latest only', async () => {
    await open()

    expect(tabs().map((tab) => tab.textContent)).toEqual(['Latest', 'For you', 'Following'])
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
    expect(getFeed).not.toHaveBeenCalled()
    expect(getPublishedArchivePosts).toHaveBeenCalledTimes(1)
  })

  it('asks for nothing while the session loads and the URL carries a feed', async () => {
    auth.status = 'loading'
    await open('/?feed=for-you')

    expect(getFeed).not.toHaveBeenCalled()
    expect(getPublishedArchivePosts).not.toHaveBeenCalled()
    expect(search).toBe('?feed=for-you')
  })

  it('fills the Signature and the grid from For you with page 1 and limit 10', async () => {
    await open('/?feed=for-you')

    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(getFeed.mock.calls[0][0]).toBe('for-you')
    expect(getFeed.mock.calls[0][1]).toMatchObject({ page: 1, limit: 10, languagePriority: 'both' })
    expect(getPublishedArchivePosts).not.toHaveBeenCalled()
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true')
    expect(container.textContent).toContain('Blog 1')
    expect(container.textContent).toContain('Blog 3')
    expect(container.textContent).not.toContain('Blog 41')
    expect(container.textContent).toContain('More for you')
    expect(container.textContent).toContain('Your feed')
  })

  it('links See all to the blog with the same feed', async () => {
    await open('/?feed=for-you')
    expect(link('See all blogs')?.getAttribute('href')).toBe('/blog?feed=for-you')

    getFeed.mockResolvedValue(
      feedPage({ feed: 'following', personalized: undefined, hasFollows: true }),
    )
    await act(async () => tabs()[2].click())
    await settle()

    expect(search).toBe('?feed=following')
    expect(link('See all blogs')?.getAttribute('href')).toBe('/blog?feed=following')
    expect(container.textContent).toContain('More from writers you follow')
  })

  it('pushes the tab and swaps between the feed and Latest', async () => {
    await open()
    await act(async () => tabs()[1].click())
    await settle()

    expect(navigationType).toBe('PUSH')
    expect(search).toBe('?feed=for-you')
    expect(getFeed).toHaveBeenCalledTimes(1)

    getPublishedArchivePosts.mockClear()
    await act(async () => tabs()[0].click())
    await settle()

    expect(search).toBe('')
    expect(getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Blog 41')
  })

  it('draws no divider for a personalised For you and the E1 divider for Following', async () => {
    const mixed = [post(1, 'vi'), post(2, 'vi'), post(3, 'en'), post(4, 'en')]
    getFeed.mockResolvedValue(feedPage({ posts: mixed, languagePriority: 'vi', total: 4 }))
    await open('/?feed=for-you')
    expect(container.querySelector('[data-language-divider]')).toBeNull()

    getFeed.mockResolvedValue(
      feedPage({
        feed: 'following',
        personalized: undefined,
        hasFollows: true,
        posts: mixed,
        languagePriority: 'vi',
        total: 4,
      }),
    )
    await act(async () => tabs()[2].click())
    await settle()
    expect(container.querySelector('[data-language-divider]')).not.toBeNull()
  })

  it('shows the Choose topics notice and the plain list when For you is not personalised', async () => {
    getFeed.mockResolvedValue(feedPage({ personalized: false }))
    await open('/?feed=for-you')

    expect(container.textContent).toContain('Choose topics you like and For you puts them first.')
    expect(
      Array.from(container.querySelectorAll('button')).some(
        (b) => b.textContent === 'Choose topics',
      ),
    ).toBe(true)
    expect(container.textContent).toContain('Blog 1')
  })

  it('shows the no-follows state on Following', async () => {
    getFeed.mockResolvedValue(
      feedPage({
        feed: 'following',
        personalized: undefined,
        hasFollows: false,
        posts: [],
        total: 0,
      }),
    )
    await open('/?feed=following')

    expect(container.textContent).toContain('No blogs from writers you follow yet.')
    expect(link('Browse blogs')?.getAttribute('href')).toBe('/blog')
    expect(container.textContent).not.toContain('Keep reading')
  })

  it('shows the nothing-new state when the followed writers have no posts', async () => {
    getFeed.mockResolvedValue(
      feedPage({
        feed: 'following',
        personalized: undefined,
        hasFollows: true,
        posts: [],
        total: 0,
      }),
    )
    await open('/?feed=following')

    expect(container.textContent).toContain('No new blogs from writers you follow yet.')
  })

  it('shows a retry on failure with the tabs still usable', async () => {
    getFeed.mockRejectedValueOnce(new ApiError('boom', 500))
    await open('/?feed=for-you')

    expect(container.textContent).toContain('We could not load this list.')
    expect(tabs()).toHaveLength(3)

    const retry = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Try to load this list again'),
    )!
    await act(async () => retry.click())
    await settle()

    expect(getFeed).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain('Blog 1')
  })

  it('shows a sign-in prompt with the return path when the session ends mid-view (401)', async () => {
    getFeed.mockRejectedValue(new ApiError('Unauthorized', 401))
    await open('/?feed=for-you')

    expect(container.textContent).toContain('Sign in again to see this list.')
    expect(search).toBe('?feed=for-you')
    expect(getPublishedArchivePosts).not.toHaveBeenCalled()
    await act(async () => link('Sign in')!.click())
    expect(routeState).toEqual({ from: '/?feed=for-you' })
  })

  it('keeps the prompt when the auth context goes to guest with the 401', async () => {
    getFeed.mockImplementation(async () => {
      auth.status = 'unauthenticated'
      throw new ApiError('Unauthorized', 401)
    })
    await open('/?feed=following')

    expect(container.textContent).toContain('Sign in again to see this list.')
    expect(search).toBe('?feed=following')
    expect(tabs()).toHaveLength(0)
  })

  it('says to wait on a 429, as /blog does', async () => {
    getFeed.mockRejectedValue(new ApiError('Too many', 429, 3000))
    await open('/?feed=for-you')

    expect(container.textContent).toContain('Wait a moment, then try again.')
  })

  it('draws one tabpanel around the Signature, labelled by the selected tab', async () => {
    await open('/?feed=following')

    const panel = container.querySelector('[role="tabpanel"]')!
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[2].id)
    expect(panel.textContent).toContain('Blog 1')
  })

  it('keeps Latest failures on their own retry', async () => {
    getPublishedArchivePosts.mockRejectedValueOnce(new Error('down'))
    await open()

    expect(container.textContent).toContain('We could not load the latest writing.')
    expect(getFeed).not.toHaveBeenCalled()
  })
})

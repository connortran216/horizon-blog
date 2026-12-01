// @vitest-environment jsdom

/**
 * The topic page: the states it shows and the requests it makes. The service is
 * mocked at the `getBlogService` boundary, and the page is mounted under the real
 * `/topics/:topic` route, so the slug it asks for is the one the router hands it.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core'
import theme from '../../../theme/horizon'
import TopicPage from './TopicPage'

const service = vi.hoisted(() => ({ getPublicTopic: vi.fn(), getPublishedTopicPosts: vi.fn() }))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

const TOPIC = { id: 3, slug: 'engineering', name: 'Engineering' }

const detail = (over: Record<string, unknown> = {}) => ({
  id: 3,
  slug: 'engineering',
  name: 'Engineering',
  description: 'How software gets built.',
  postCount: 3,
  hidden: false,
  topAuthors: [
    { id: 7, name: 'Ada Lovelace', postCount: 2 },
    { id: 8, name: 'Linus T', postCount: 1 },
  ],
  ...over,
})

const summary = (id: number, over: Record<string, unknown> = {}) => ({
  id: String(id),
  title: `Post ${id}`,
  excerpt: `Excerpt ${id}`,
  author: { id: 1, username: 'Connor Tran' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  publishedAt: '2026-06-01T00:00:00Z',
  tags: ['react'],
  status: 'published',
  slug: String(id),
  topic: TOPIC,
  language: 'en',
  ...over,
})

const pageOf = (posts: unknown[], over: Record<string, unknown> = {}) => ({
  posts,
  page: 1,
  limit: 10,
  total: posts.length,
  ...over,
})

let container: HTMLDivElement
let root: Root

const LocationProbe = () => {
  const { pathname, search, hash } = useLocation()
  return <output data-testid="location">{`${pathname}${search}${hash}`}</output>
}

const currentLocation = () => container.querySelector('[data-testid="location"]')?.textContent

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
        <MemoryRouter key={path} initialEntries={[path]}>
          <Routes>
            <Route
              path="/topics/:topic"
              element={
                <>
                  <LocationProbe />
                  <TopicPage />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </ChakraProvider>,
    )
  })
  await settle()
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  service.getPublicTopic.mockReset()
  service.getPublishedTopicPosts.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

const hrefs = () => Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'))

describe('TopicPage', () => {
  it('draws no results heading, only skeletons, while the topic is loading', async () => {
    service.getPublicTopic.mockReturnValue(new Promise(() => undefined))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')

    // The header skeleton stands in for the name, and the results are skeletons too:
    // no heading is built from a name that has not arrived.
    expect(container.querySelector('h1')).toBeNull()
    expect(container.querySelector('h2')).toBeNull()
    expect(container.textContent).not.toContain('Blogs in')
    expect(container.querySelector('[aria-label="this topic"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="the blogs in this topic"]')).not.toBeNull()
  })

  it('shows the name, description, count and posts', async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1), summary(2), summary(3)]))

    await open('/topics/engineering')

    expect(service.getPublicTopic).toHaveBeenCalledWith('engineering')
    expect(service.getPublishedTopicPosts).toHaveBeenCalledWith('engineering', 1, 10)
    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
    expect(container.querySelector('header p')?.textContent).toBe('Topic')
    expect(container.textContent).toContain('How software gets built.')
    expect(container.textContent).toContain('3 blogs')
    expect(container.textContent).toContain('Blogs in Engineering')
    expect(container.textContent).toContain('Latest blogs')
    expect(container.textContent).toContain('Post 1')
    expect(container.textContent).toContain('Post 3')
    expect(container.textContent).not.toMatch(/null|undefined/)
  })

  it('lists the top authors with links to their pages', async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')

    const heading = Array.from(container.querySelectorAll('h2')).find(
      (node) => node.textContent === 'Who writes here',
    )
    expect(heading).toBeDefined()
    expect(container.textContent).toContain('2 blogs in Engineering')
    expect(container.textContent).toContain('1 blog in Engineering')
    expect(hrefs().some((href) => href?.startsWith('/authors/'))).toBe(true)
  })

  it('shows an author whose page cannot be built without a link, and does not crash', async () => {
    service.getPublicTopic.mockResolvedValue(
      detail({ topAuthors: [{ id: 2 ** 40, name: 'Huge Id', postCount: 2 }] }),
    )
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')

    expect(container.textContent).toContain('Huge Id')
    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
    expect(hrefs().filter((href) => href?.startsWith('/authors/'))).toEqual([])
  })

  it('hides Who writes here when there are no authors', async () => {
    service.getPublicTopic.mockResolvedValue(detail({ topAuthors: [] }))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')

    expect(container.textContent).not.toContain('Who writes here')
  })

  it('paginates with ?page', async () => {
    service.getPublicTopic.mockResolvedValue(detail({ postCount: 25 }))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(11)], { page: 2, total: 25 }))

    await open('/topics/engineering?page=2')

    expect(service.getPublishedTopicPosts).toHaveBeenCalledWith('engineering', 2, 10)
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).not.toBeNull()
  })

  it('shows not-found with a link to /blog for an unknown topic', async () => {
    service.getPublicTopic.mockRejectedValue(new ApiError('Topic not found', 404))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([]))

    await open('/topics/no-such-topic')

    expect(container.textContent).toContain("We couldn't find that topic")
    expect(container.textContent).toContain('It may have been renamed, or the address has a typo.')
    expect(container.querySelector('a[href="/blog"]')?.textContent).toContain('Browse all blogs')
    expect(container.querySelector('article')).toBeNull()
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).toBeNull()
    expect(container.textContent).not.toContain('Try to load')
  })

  it('shows no posts under an unknown topic even when the list answered with some', async () => {
    service.getPublicTopic.mockRejectedValue(new ApiError('Topic not found', 404))
    service.getPublishedTopicPosts.mockResolvedValue(
      pageOf([summary(1, { topic: { id: 9, slug: 'design', name: 'Design' } })], { total: 40 }),
    )

    await open('/topics/no-such-topic')

    expect(container.textContent).not.toContain('Post 1')
    expect(container.querySelector('article')).toBeNull()
  })

  it.each(['/topics/a%20b', '/topics/%2F%2Fevil.com', '/topics/100%', '/topics/%ZZ'])(
    'asks nothing for the malformed %s',
    async (path) => {
      await open(path)

      expect(service.getPublicTopic).not.toHaveBeenCalled()
      expect(service.getPublishedTopicPosts).not.toHaveBeenCalled()
      expect(container.textContent).toContain("We couldn't find that topic")
      expect(container.querySelector('a[href="/blog"]')).not.toBeNull()
      expect(currentLocation()).toBe(path)
    },
  )

  it('asks nothing for a slug longer than 64 characters', async () => {
    await open(`/topics/${'a'.repeat(65)}`)

    expect(service.getPublicTopic).not.toHaveBeenCalled()
    expect(service.getPublishedTopicPosts).not.toHaveBeenCalled()
  })

  it('treats a list without the topic as empty', async () => {
    service.getPublicTopic.mockResolvedValue(detail({ postCount: 0, topAuthors: [] }))
    // A backend that ignored `topic=` would answer with the whole archive.
    service.getPublishedTopicPosts.mockResolvedValue(
      pageOf(
        [
          summary(1, { topic: { id: 9, slug: 'design', name: 'Design' } }),
          summary(2, { topic: null }),
        ],
        { total: 40 },
      ),
    )

    await open('/topics/engineering')

    expect(container.querySelector('article')).toBeNull()
    expect(container.textContent).not.toContain('Post 1')
    expect(container.textContent).not.toContain('40 blogs')
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).toBeNull()
    expect(container.textContent).toContain('Nothing has been published in this topic yet.')
    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
  })

  it('shows the empty state for a visible topic with no posts', async () => {
    service.getPublicTopic.mockResolvedValue(detail({ postCount: 0, topAuthors: [] }))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([]))

    await open('/topics/engineering')

    expect(container.textContent).toContain(
      'Nothing has been published in this topic yet. Keep browsing the latest writing across Horizon.',
    )
    expect(container.querySelector('a[href="/blog"]')?.textContent).toContain('Browse all blogs')
    expect(container.textContent).not.toMatch(/\d+ blogs?/)
  })

  it('keeps the pager on a page past the end', async () => {
    service.getPublicTopic.mockResolvedValue(detail({ postCount: 25 }))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([], { page: 9, total: 25 }))

    await open('/topics/engineering?page=9')

    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
    expect(container.textContent).toContain('25 blogs')
    expect(container.querySelector('article')).toBeNull()
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).not.toBeNull()
  })

  it('shows the page retry when the detail fails', async () => {
    service.getPublicTopic.mockRejectedValue(new ApiError('boom', 500))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')

    expect(container.textContent).toContain('We could not load this topic.')
    expect(container.textContent).toContain('Try to load this topic again')
    expect(container.textContent).not.toContain("We couldn't find that topic")
    expect(container.textContent).not.toContain('Post 1')
  })

  it('shows the list retry when only the list fails', async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockRejectedValue(new ApiError('boom', 500))

    await open('/topics/engineering')

    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
    expect(container.textContent).toContain('We could not load the blogs in this topic.')
    expect(container.textContent).toContain('Try to load the blogs in this topic again')
    expect(container.textContent).not.toContain('3 blogs')
  })

  it('retries only the list and recovers', async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts
      .mockRejectedValueOnce(new ApiError('boom', 500))
      .mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')
    const retry = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Try to load the blogs in this topic again'),
    )
    await act(async () => {
      retry?.click()
    })
    await settle()

    expect(service.getPublicTopic).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Post 1')
  })

  it('renders a hidden topic like any other', async () => {
    service.getPublicTopic.mockResolvedValue(detail({ hidden: true }))
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1)]))

    await open('/topics/engineering')

    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
    expect(container.textContent).toContain('Post 1')
    expect(container.textContent).not.toMatch(/hidden/i)
  })

  it("shows no topic kicker on the topic's own cards", async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockResolvedValue(pageOf([summary(1), summary(2)]))

    await open('/topics/engineering')

    expect(hrefs().filter((href) => href?.startsWith('/topics/'))).toEqual([])
    expect(container.querySelector('[aria-label^="Topic:"]')).toBeNull()
  })
})

describe('TopicPage canonical slug', () => {
  const real = () => pageOf([summary(1)])

  it.each([
    ['/topics/Engineering', '/topics/engineering'],
    ['/topics/ENGINEERING?page=2#top', '/topics/engineering?page=2#top'],
    ['/topics/%65ngineering', '/topics/engineering'],
    ['/topics/engineering/', '/topics/engineering'],
  ])('replaces %s with %s', async (from, to) => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockResolvedValue(real())

    await open(from)

    expect(currentLocation()).toBe(to)
    expect(service.getPublicTopic.mock.calls.every(([slug]) => slug === 'engineering')).toBe(true)
    expect(container.querySelector('h1')?.textContent).toBe('Engineering')
  })

  it.each(['/topics/%2F%2Fevil.com', '/topics/%5C%5Cevil.com', '/topics/a%0D%0Ab'])(
    'never redirects %s anywhere: it is not a slug',
    async (path) => {
      await open(path)

      expect(currentLocation()).toBe(path)
      expect(service.getPublicTopic).not.toHaveBeenCalled()
    },
  )
})

describe('TopicPage language divider', () => {
  it('draws the language divider from the response echo', async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockResolvedValue(
      pageOf(
        [
          summary(1, { language: 'en' }),
          summary(2, { language: 'en' }),
          summary(3, { language: null }),
        ],
        { languagePriority: 'en' },
      ),
    )

    await open('/topics/engineering')

    const divider = container.querySelector('[data-language-divider]')
    expect(divider?.textContent).toContain('English blogs come first. The rest follow.')
    const ids = Array.from(
      container.querySelectorAll('[data-blog-result], [data-language-divider]'),
    ).map((node) =>
      node.hasAttribute('data-language-divider')
        ? 'divider'
        : node.getAttribute('data-blog-result'),
    )
    expect(ids).toEqual(['1', '2', 'divider', '3'])
  })

  it('says so when page 1 has nothing in the preferred language', async () => {
    service.getPublicTopic.mockResolvedValue(detail())
    service.getPublishedTopicPosts.mockResolvedValue(
      pageOf([summary(1, { language: 'vi' }), summary(2, { language: 'vi' })], {
        languagePriority: 'en',
      }),
    )

    await open('/topics/engineering')

    expect(container.querySelector('[data-language-divider]')).toBeNull()
    expect(container.querySelector('[data-language-notice]')?.textContent).toBe(
      'No blogs in English yet, so every language is shown.',
    )
  })
})

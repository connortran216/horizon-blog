// @vitest-environment jsdom

/**
 * The tag page: the states it shows and the request it makes. The service is
 * mocked at the `getBlogService` boundary, and the page is mounted under the
 * real `/tags/:tag` route so the tag it asks for is the one the router hands it.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, toPublicTagPath } from '../../../core'
import theme from '../../../theme/horizon'
import TagPage from './TagPage'

const service = vi.hoisted(() => ({ getPublishedTagPosts: vi.fn() }))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

const summary = (id: number) => ({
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
              path="/tags/:tag"
              element={
                <>
                  <LocationProbe />
                  <TagPage />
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
  service.getPublishedTagPosts.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('TagPage', () => {
  it("lists the tag's posts with the count", async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [summary(1), summary(2), summary(3)],
      page: 1,
      limit: 10,
      total: 3,
    })

    await open('/tags/react')

    expect(service.getPublishedTagPosts).toHaveBeenCalledWith('react', 1, 10)
    expect(container.textContent).toContain('#react')
    expect(container.textContent).toContain('3 blogs')
    expect(container.textContent).toContain('Post 1')
    expect(container.textContent).toContain('Post 3')
    expect(container.querySelector('h1')?.textContent).toContain('#react')
  })

  it('says 1 blog, not 1 blogs', async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [summary(1)],
      page: 1,
      limit: 10,
      total: 1,
    })

    await open('/tags/react')

    expect(container.textContent).toContain('1 blog')
    expect(container.textContent).not.toContain('1 blogs')
  })

  it('paginates with ?page', async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [summary(11)],
      page: 2,
      limit: 10,
      total: 25,
    })

    await open('/tags/react?page=2')

    expect(service.getPublishedTagPosts).toHaveBeenCalledWith('react', 2, 10)
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).not.toBeNull()
  })

  it('treats a bad ?page as the first page', async () => {
    service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })

    await open('/tags/react?page=abc')

    expect(service.getPublishedTagPosts).toHaveBeenCalledWith('react', 1, 10)
  })

  it('shows the empty state with a link to /blog for an unknown tag', async () => {
    service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })

    await open('/tags/no-such-tag')

    expect(container.textContent).toContain('#no-such-tag')
    expect(container.textContent).toContain('No blogs yet')
    expect(container.querySelector('a[href="/blog"]')?.textContent).toContain('Browse all blogs')
    expect(container.querySelector('article')).toBeNull()
  })

  it('says Tag, not Topic, wherever the page names itself', async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [summary(1)],
      page: 1,
      limit: 10,
      total: 1,
    })

    await open('/tags/react')

    expect(container.querySelector('header p')?.textContent).toBe('Tag')
    expect(container.textContent).not.toMatch(/topic/i)
  })

  it('shows the retry state on failure', async () => {
    service.getPublishedTagPosts.mockRejectedValue(new ApiError('boom', 500))

    await open('/tags/react')

    expect(container.textContent).toContain('#react')
    expect(container.textContent).toContain('We could not load the blogs for this tag.')
    expect(container.textContent).toContain('Try to load the blogs for this tag again')
    expect(container.textContent).not.toContain('No blogs yet')
  })

  it('shows an encoded tag name once decoded', async () => {
    service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })

    await open('/tags/khoa-h%E1%BB%8Dc')

    expect(service.getPublishedTagPosts).toHaveBeenCalledWith('khoa-học', 1, 10)
    expect(container.querySelector('h1')?.textContent).toContain('#khoa-học')
  })
})

describe('TagPage with tags that need encoding', () => {
  it.each(['khoa-học-máy-tính', 'c++', 'c#', 'a/b', '100%', '%41', 'a-b'])(
    'asks for %s exactly once-decoded',
    async (tag) => {
      service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })

      await open(toPublicTagPath(tag))

      expect(service.getPublishedTagPosts).toHaveBeenCalledTimes(1)
      expect(service.getPublishedTagPosts).toHaveBeenCalledWith(tag, 1, 10)
      expect(container.querySelector('h1')?.textContent).toContain(`#${tag}`)
    },
  )

  it.each(['/tags/100%', '/tags/%E0%A4%A', '/tags/%ZZ'])(
    'is not found, and makes no request, for the malformed %s',
    async (path) => {
      await open(path)

      expect(service.getPublishedTagPosts).not.toHaveBeenCalled()
      expect(container.textContent).toContain('Browse all blogs')
      expect(container.querySelector('a[href="/blog"]')).not.toBeNull()
    },
  )
})

describe('TagPage with a tag the backend cannot resolve', () => {
  // The backend ignores a tag name it does not know and returns the whole archive.
  const wholeArchive = (page: number) => ({
    posts: [summary(1), summary(2)].map((post) => ({ ...post, tags: ['api'] })),
    page,
    limit: 10,
    total: 40,
  })

  it.each([
    ['/tags/made-up-tag', 1],
    ['/tags/made-up-tag?page=2', 2],
  ])('shows the empty state, no posts and no count, for %s', async (path, page) => {
    service.getPublishedTagPosts.mockResolvedValue(wholeArchive(page))

    await open(path)

    expect(container.querySelector('article')).toBeNull()
    expect(container.textContent).not.toContain('Post 1')
    expect(container.textContent).not.toContain('40 blogs')
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).toBeNull()
    expect(container.textContent).toContain('No blogs yet')
    expect(container.querySelector('a[href="/blog"]')?.textContent).toContain('Browse all blogs')
  })

  it('shows the empty state when only some of the posts carry the tag', async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [summary(1), { ...summary(2), tags: ['api'] }],
      page: 1,
      limit: 10,
      total: 12,
    })

    await open('/tags/react')

    expect(container.querySelector('article')).toBeNull()
    expect(container.textContent).not.toContain('12 blogs')
    expect(container.textContent).toContain('No blogs yet')
  })

  it("keeps the count and the pager on a real tag's page past the end", async () => {
    // Same as /blog: an empty page of a listing that has posts is not an empty listing.
    service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 9, limit: 10, total: 25 })

    await open('/tags/react?page=9')

    expect(container.querySelector('h1')?.textContent).toBe('#react')
    expect(container.textContent).toContain('25 blogs')
    expect(container.textContent).toContain('No blogs yet')
    expect(container.querySelector('article')).toBeNull()
    const pager = container.querySelector('nav[aria-label="Blog pagination"]')
    expect(pager).not.toBeNull()
    expect(pager?.textContent).toContain('1')
  })

  it('shows no count and no pager when a tag has no posts at all', async () => {
    service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })

    await open('/tags/react')

    expect(container.textContent).not.toMatch(/\d+ blogs?/)
    expect(container.textContent).toContain('No blogs yet')
    expect(container.querySelector('nav[aria-label="Blog pagination"]')).toBeNull()
  })

  it('still lists a real tag whose posts spell it differently', async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [{ ...summary(1), tags: ['React', 'api'] }],
      page: 1,
      limit: 10,
      total: 1,
    })

    await open('/tags/react')

    expect(container.textContent).toContain('Post 1')
    expect(container.textContent).toContain('1 blog')
  })
})

describe('TagPage canonical tag', () => {
  const real = (tag: string) => ({
    posts: [{ ...summary(1), tags: [tag] }],
    page: 1,
    limit: 10,
    total: 1,
  })

  it.each([
    ['/tags/React', '/tags/react'],
    ['/tags/a%20b', '/tags/a-b'],
    ['/tags/%20react%20', '/tags/react'],
    ['/tags/React?page=2#top', '/tags/react?page=2#top'],
  ])('replaces %s with %s, asking for the key', async (from, to) => {
    service.getPublishedTagPosts.mockImplementation(async (tag: string) => real(tag))

    await open(from)

    expect(currentLocation()).toBe(to)
    expect(
      service.getPublishedTagPosts.mock.calls.every(
        ([tag]) => tag === to.match(/^\/tags\/([^?#]+)/)?.[1],
      ),
    ).toBe(true)
    expect(container.querySelector('h1')?.textContent).toBe(
      `#${decodeURIComponent(to.slice(6).split(/[?#]/)[0])}`,
    )
  })

  it.each([
    ['/tags/%2F%2FEvil.com', '/tags/%2F%2Fevil.com'],
    ['/tags/%5C%5CEvil.com', '/tags/%5C%5Cevil.com'],
  ])('builds the redirect for %s from the key, so it stays on this site', async (from, to) => {
    service.getPublishedTagPosts.mockImplementation(async (tag: string) => real(tag))

    await open(from)

    expect(currentLocation()).toBe(to)
    expect(currentLocation()).not.toContain('//')
  })
})

describe('TagPage with a name that is not a tag', () => {
  it.each([
    ['a comma', '/tags/react%2Cgo'],
    ['no key', '/tags/%E2%80%8B'],
    ['more than 50 characters', `/tags/${'a'.repeat(51)}`],
  ])('is unknown, and makes no request, for %s', async (_, path) => {
    await open(path)

    expect(service.getPublishedTagPosts).not.toHaveBeenCalled()
    expect(container.querySelector('h1')?.textContent).toBe('Unknown tag')
    expect(container.querySelector('a[href="/blog"]')).not.toBeNull()
    expect(currentLocation()).toBe(path)
  })

  it('asks for a tag of exactly 50 characters', async () => {
    service.getPublishedTagPosts.mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })

    await open(`/tags/${'a'.repeat(50)}`)

    expect(service.getPublishedTagPosts).toHaveBeenCalledWith('a'.repeat(50), 1, 10)
  })
})

describe('TagPage language divider', () => {
  it('draws the language divider from the response echo', async () => {
    service.getPublishedTagPosts.mockResolvedValue({
      posts: [
        { ...summary(1), language: 'vi' },
        { ...summary(2), language: 'vi' },
        { ...summary(3), language: 'en' },
      ],
      page: 1,
      limit: 10,
      total: 3,
      languagePriority: 'vi',
    })

    await open('/tags/react')

    const divider = container.querySelector('[data-language-divider]')
    expect(divider?.textContent).toContain('More blogs')
    expect(divider?.textContent).toContain('Vietnamese blogs come first. The rest follow.')
    const ids = Array.from(
      container.querySelectorAll('[data-blog-result], [data-language-divider]'),
    ).map((node) =>
      node.hasAttribute('data-language-divider')
        ? 'divider'
        : node.getAttribute('data-blog-result'),
    )
    expect(ids).toEqual(['1', '2', 'divider', '3'])
  })

  it('draws nothing when the response echoes both or no order', async () => {
    for (const languagePriority of ['both', undefined]) {
      service.getPublishedTagPosts.mockResolvedValue({
        posts: [
          { ...summary(1), language: 'vi' },
          { ...summary(2), language: 'en' },
        ],
        page: 1,
        limit: 10,
        total: 2,
        languagePriority,
      })

      await open('/tags/react')

      expect(container.querySelector('[data-language-divider]')).toBeNull()
      expect(container.querySelector('[data-language-notice]')).toBeNull()
    }
  })
})

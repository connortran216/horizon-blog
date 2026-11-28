// @vitest-environment jsdom

/**
 * The tag page: the states it shows and the request it makes. The service is
 * mocked at the `getBlogService` boundary, and the page is mounted under the
 * real `/tags/:tag` route so the tag it asks for is the one the router hands it.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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
            <Route path="/tags/:tag" element={<TagPage />} />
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

  it('shows the retry state on failure', async () => {
    service.getPublishedTagPosts.mockRejectedValue(new ApiError('boom', 500))

    await open('/tags/react')

    expect(container.textContent).toContain('#react')
    expect(container.textContent).toContain('We could not load the blogs for this topic.')
    expect(container.textContent).toContain('Try to load the blogs for this topic again')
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
  it.each(['khoa-học-máy-tính', 'c++', 'c#', 'a/b', '100%', '%41', 'a b'])(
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

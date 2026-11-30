// @vitest-environment jsdom

/**
 * The author page on post summaries: the states it shows and the request it
 * makes. The service is mocked at the `getBlogService` boundary; nothing here
 * touches `GET /users/:id/posts`.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core'
import theme from '../../../theme/horizon'
import AuthorArchivePage from './AuthorArchivePage'

const service = vi.hoisted(() => ({
  getPublicAuthorProfile: vi.fn(),
  getPublicAuthorPosts: vi.fn(),
  resolveAuthorIdBySlug: vi.fn(),
}))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, status: 'unauthenticated' }),
}))

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

const PATH = '/authors/connor-tran-aa1K2Lroie'

const summary = (id: number, excerpt: string) => ({
  id: String(id),
  title: `Post ${id}`,
  excerpt,
  author: { id: 1, username: 'Connor Tran' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  publishedAt: '2026-06-01T00:00:00Z',
  tags: [],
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

const open = async (path = PATH) => {
  await act(async () => {
    root.render(
      <ChakraProvider theme={theme}>
        <MemoryRouter key={path} initialEntries={[path]}>
          <Routes>
            <Route path="/authors/:authorName" element={<AuthorArchivePage />} />
          </Routes>
        </MemoryRouter>
      </ChakraProvider>,
    )
  })
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  Object.values(service).forEach((mock) => mock.mockReset())
  service.getPublicAuthorProfile.mockResolvedValue({ id: 1, name: 'Connor Tran' })
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('AuthorArchivePage on summaries', () => {
  it('shows the skeleton while summaries load', async () => {
    service.getPublicAuthorPosts.mockReturnValue(new Promise(() => undefined))

    await open()
    await settle()

    expect(container.textContent).toContain('Connor Tran')
    expect(
      container.querySelectorAll('[aria-busy="true"], [role="status"]').length,
    ).toBeGreaterThan(0)
    expect(container.textContent).not.toContain('published blogs')
  })

  it('shows the empty state for an author with no blogs', async () => {
    service.getPublicAuthorPosts.mockResolvedValue({ posts: [], page: 1, limit: 6, total: 0 })

    await open()
    await settle()

    expect(container.textContent).toContain('0 published blogs')
    expect(container.textContent).toContain('Explore the blog')
  })

  it('shows the list error with retry when summaries fail', async () => {
    service.getPublicAuthorPosts.mockRejectedValue(new ApiError('boom', 500))

    await open()
    await settle()

    expect(container.textContent).toContain('Connor Tran')
    expect(container.textContent).toContain('Please try again, or browse another author.')
    expect(container.textContent).toMatch(/retry|try again/i)
  })

  it('shows not found when summaries answer 404', async () => {
    service.getPublicAuthorProfile.mockRejectedValue(new ApiError('Not found', 404))
    service.resolveAuthorIdBySlug.mockRejectedValue(new ApiError('Author not found', 404))
    service.getPublicAuthorPosts.mockRejectedValue(new ApiError('Not found', 404))

    await open()
    await settle()

    expect(container.textContent).toContain('This author page does not exist')
  })

  it('renders a two-post author with the same rows, count and no pagination change', async () => {
    service.getPublicAuthorPosts.mockResolvedValue({
      posts: [summary(1, 'First API excerpt.'), summary(2, 'Second API excerpt.')],
      page: 1,
      limit: 6,
      total: 2,
    })

    await open()
    await settle()

    expect(container.textContent).toContain('2 published blogs')
    expect(container.querySelectorAll('h3')).toHaveLength(2)
    expect(container.textContent).toContain('First API excerpt.')
    expect(container.textContent).toContain('Second API excerpt.')
    expect(container.querySelector('a[href^="/blog/"]')).not.toBeNull()
    expect(container.querySelector('nav[aria-label="Author archive pagination"]')).toBeNull()
  })

  it('renders the follower count for a guest', async () => {
    service.getPublicAuthorProfile.mockResolvedValue({
      id: 1,
      name: 'Connor Tran',
      follower_count: 1204,
    })
    service.getPublicAuthorPosts.mockResolvedValue({ posts: [], page: 1, limit: 6, total: 0 })

    await open()
    await settle()

    expect(container.textContent).toContain('Followers')
    expect(container.textContent).toContain('1,204')
  })

  it('moves to page 2 and requests page=2', async () => {
    service.getPublicAuthorPosts.mockImplementation(async (_id: string, page: number) => ({
      posts: [summary(page, `Excerpt for page ${page}.`)],
      page,
      limit: 6,
      total: 13,
    }))

    await open()
    await settle()
    expect(service.getPublicAuthorPosts).toHaveBeenCalledWith('1', 1, 6)
    expect(container.textContent).toContain('13 published blogs')

    await open(`${PATH}?page=2`)
    await settle()

    expect(service.getPublicAuthorPosts).toHaveBeenLastCalledWith('1', 2, 6)
    expect(container.textContent).toContain('Excerpt for page 2.')
  })
})

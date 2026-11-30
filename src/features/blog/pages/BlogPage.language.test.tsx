// @vitest-environment jsdom

/**
 * /blog and the language divider: the divider comes from the echoed order and the post languages,
 * never from the request, and it is not drawn for search results. The service is mocked at the
 * `getBlogService` boundary.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../../core/utils/language-priority'
import BlogPage from './BlogPage'

/* The page asks who is signed in for the feed tabs; these tests are about the archive, as a guest. */
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ status: 'unauthenticated' }),
}))

const service = vi.hoisted(() => ({
  getPublishedArchivePosts: vi.fn(),
  getPopularTags: vi.fn(),
}))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.mock('../../topics/usePublicTopics', () => ({
  usePublicTopics: () => [],
  usePublicTopicsState: () => ({ topics: [], settled: true }),
}))
vi.mock('../../series/components/SeriesShelf', () => ({ default: () => null }))

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

const summary = (id: number, language: 'en' | 'vi' | null) => ({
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
        <LanguagePriorityProvider>
          <MemoryRouter initialEntries={[path]}>
            <BlogPage />
          </MemoryRouter>
        </LanguagePriorityProvider>
      </ChakraProvider>,
    )
  })
  await settle()
}

const sequence = () =>
  Array.from(container.querySelectorAll('[data-blog-result], [data-language-divider]')).map(
    (node) =>
      node.hasAttribute('data-language-divider')
        ? 'divider'
        : node.getAttribute('data-blog-result'),
  )

beforeEach(() => {
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  service.getPublishedArchivePosts.mockReset()
  service.getPopularTags.mockReset().mockResolvedValue([])
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('BlogPage language divider', () => {
  it('draws the language divider from the response echo', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [summary(1, 'vi'), summary(2, 'vi'), summary(3, 'en'), summary(4, null)],
      page: 1,
      limit: 10,
      total: 4,
      languagePriority: 'vi',
      grouped: true,
    })

    await open('/blog')

    expect(service.getPublishedArchivePosts).toHaveBeenCalledWith(
      expect.objectContaining({ languagePriority: 'vi' }),
    )
    expect(sequence()).toEqual(['1', '2', 'divider', '3', '4'])
  })

  it('follows the echo, not the stored choice', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [summary(1, 'vi'), summary(2, 'en')],
      page: 1,
      limit: 10,
      total: 2,
      languagePriority: 'both',
      grouped: true,
    })

    await open('/blog')

    expect(sequence()).toEqual(['1', '2'])
  })

  it('draws no divider for search results', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [summary(1, 'vi'), summary(2, 'en')],
      page: 1,
      limit: 10,
      total: 2,
      languagePriority: 'vi',
      grouped: false,
    })

    await open('/blog?q=database')

    expect(sequence()).toEqual(['1', '2'])
    expect(container.querySelector('[data-language-notice]')).toBeNull()
  })

  it('draws the divider at the top of a later page that starts with another language', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'en')
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [summary(11, 'vi'), summary(12, 'vi')],
      page: 2,
      limit: 10,
      total: 12,
      languagePriority: 'en',
      grouped: true,
    })

    await open('/blog?page=2')

    expect(sequence()).toEqual(['divider', '11', '12'])
  })
})

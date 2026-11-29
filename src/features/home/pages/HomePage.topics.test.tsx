// @vitest-environment jsdom

/**
 * The topic row on Home never holds the page: a failing or silent topics request
 * leaves no heading, no gap and no row, and the rest of Home renders as before.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, type BlogPostSummary } from '../../../core'
import { AuthProvider } from '../../../context/AuthContext'
import theme from '../../../theme/horizon'
import HomePage from './HomePage'

const getPublishedArchivePosts = vi.fn()
const getMostReadPosts = vi.fn()
const getPublicTopics = vi.fn()

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return {
    ...actual,
    getBlogService: () => ({ getPublishedArchivePosts, getMostReadPosts, getPublicTopics }),
  }
})

vi.mock('../../media/useResolvedCoverImage', () => ({
  useResolvedCoverMedia: () => undefined,
}))

vi.mock('../../series/components/SeriesShelf', () => ({
  default: () => <div data-testid="series-shelf">Series shelf</div>,
}))

vi.mock('../../../design-system', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../design-system')>()
  return {
    ...actual,
    SynapseField: ({ children }: { children: ReactNode }) => <header>{children}</header>,
    Reveal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  }
})

/** The summaries page Home now reads, so the echoed order can be read from it. */
const page = (posts: BlogPostSummary[]) => ({ posts, page: 1, limit: 10, total: posts.length })

const post = (id: number): BlogPostSummary => ({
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
})

describe('Home topic row', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    getPublishedArchivePosts
      .mockReset()
      .mockResolvedValue(page([post(1), post(2), post(3), post(4)]))
    getMostReadPosts.mockReset().mockResolvedValue([])
    getPublicTopics.mockReset()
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
    await act(async () => {
      root.render(
        <ChakraProvider theme={theme}>
          <AuthProvider>
            <MemoryRouter>
              <HomePage />
            </MemoryRouter>
          </AuthProvider>
        </ChakraProvider>,
      )
    })
  }

  const homeStillWorks = () => {
    expect(container.querySelector('#topic-row-heading')).toBeNull()
    expect(container.textContent).not.toContain('Browse by topic')
    expect(container.querySelector('#home-latest-heading')).not.toBeNull()
    expect(container.querySelector('[data-testid="series-shelf"]')).not.toBeNull()
  }

  it('renders no topic row when the topic request fails', async () => {
    for (const failure of [new ApiError('slow down', 429), new ApiError('boom', 500)]) {
      getPublicTopics.mockRejectedValue(failure)

      await mount()
      homeStillWorks()
      act(() => root.unmount())
      root = createRoot(container)
    }
  })

  it('renders the page when topics never arrive', async () => {
    getPublicTopics.mockReturnValue(new Promise(() => undefined))

    await mount()

    homeStillWorks()
  })

  it('renders no topic row when no topic has a blog', async () => {
    getPublicTopics.mockResolvedValue([
      { id: 1, slug: 'ai', name: 'AI', description: '', postCount: 0 },
    ])

    await mount()

    homeStillWorks()
  })

  it('renders the row, with links, when topics have blogs', async () => {
    getPublicTopics.mockResolvedValue([
      { id: 1, slug: 'engineering', name: 'Engineering', description: '', postCount: 12 },
    ])

    await mount()

    expect(container.querySelector('#topic-row-heading')?.textContent).toBe('Browse by topic')
    expect(container.querySelector('a[href="/topics/engineering"]')).not.toBeNull()
  })
})

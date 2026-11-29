// @vitest-environment jsdom

/**
 * Home section order: hero, Signature, recent blogs, then the Series shelf.
 *
 * A client render, because the recent-blogs section only exists once the
 * published posts have loaded; a static render shows the loading state and
 * cannot see the order.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { AuthProvider } from '../../../context/AuthContext'
import type { BlogPostSummary } from '../../../core'
import type { PublicSeriesSummary } from '../../series/series.types'

const posts: BlogPostSummary[] = [1, 2, 3, 4].map((id) => ({
  id: String(id),
  title: `Blog ${id}`,
  excerpt: `Excerpt ${id}`,
  author: { id: 7, username: 'Connor Tran' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  readingTime: 4,
  tags: [],
  status: 'published',
  slug: String(id),
}))

const series: PublicSeriesSummary = {
  id: 9,
  slug: 'database-engineering',
  title: 'Database Engineering',
  description: 'Connected blogs about practical database design.',
  author: { id: 1, name: 'Connor Tran' },
  partCount: 4,
  updatedAt: '2026-08-16T00:00:00Z',
}

const service = vi.hoisted(() => ({
  mostRead: [] as unknown[],
  topics: [] as unknown[],
}))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return {
    ...actual,
    // Home also asks for the most-read list and the topics; no list means no block.
    getBlogService: () => ({
      getPublishedArchivePosts: async () => ({ posts, page: 1, limit: 10, total: posts.length }),
      getMostReadPosts: async () => service.mostRead,
      getPublicTopics: async () => service.topics,
    }),
  }
})

vi.mock('../../series/usePublicSeriesList', () => ({
  usePublicSeriesList: () => ({
    data: null,
    items: [series],
    loading: false,
    error: null,
    retry: vi.fn(),
  }),
}))

// The synapse field needs canvas and observers jsdom does not provide; the
// order under test does not depend on it.
vi.mock('../../../design-system', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../design-system')>()
  return {
    ...actual,
    SynapseField: ({ children }: { children: ReactNode }) => <header>{children}</header>,
    Reveal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  }
})

const HomePage = (await import('./HomePage')).default

describe('HomePage section order', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    service.mostRead = []
    service.topics = []
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('renders recent posts before the Series shelf', async () => {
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

    const latest = container.querySelector('#home-latest-heading')
    const seriesLink = Array.from(container.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('View all series'),
    )
    expect(latest).not.toBeNull()
    expect(seriesLink).toBeDefined()
    expect(
      latest!.compareDocumentPosition(seriesLink!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('places the topic row after the Signature and before Most read', async () => {
    service.mostRead = [posts[2], posts[0]]
    service.topics = [
      { id: 1, slug: 'engineering', name: 'Engineering', description: '', postCount: 12 },
      { id: 2, slug: 'ai', name: 'AI', description: '', postCount: 0 },
    ]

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

    const signature = Array.from(container.querySelectorAll('h2')).find(
      (heading) => heading.textContent === 'Blog 1',
    )
    const topicHeading = container.querySelector('#topic-row-heading')
    const mostRead = container.querySelector('#home-most-read-heading')
    const latest = container.querySelector('#home-latest-heading')

    expect(signature && topicHeading && mostRead && latest).toBeTruthy()
    expect(topicHeading!.textContent).toBe('Browse by topic')
    expect(
      signature!.compareDocumentPosition(topicHeading!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      topicHeading!.compareDocumentPosition(mostRead!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      mostRead!.compareDocumentPosition(latest!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // Topics with no blogs are not shown.
    expect(container.querySelector('a[href="/topics/engineering"]')).not.toBeNull()
    expect(container.querySelector('a[href="/topics/ai"]')).toBeNull()
  })
})

// @vitest-environment jsdom

/**
 * Where the "Most read" block sits on Home, and that it never holds the page.
 *
 * A separate file from `HomePage.test.tsx` because it needs a client render
 * under jsdom (effects must run), while those tests render to static markup.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import { AuthProvider } from '../../../context/AuthContext'
import theme from '../../../theme/horizon'
import HomePage from './HomePage'

const getPublishedArchivePosts = vi.fn()
const getMostReadPosts = vi.fn()

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => ({ getPublishedArchivePosts, getMostReadPosts }) }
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
    // The synapse field needs canvas and observers jsdom does not provide.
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

describe('Home most-read block', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    getPublishedArchivePosts
      .mockReset()
      .mockResolvedValue(page([post(1), post(2), post(3), post(4)]))
    getMostReadPosts.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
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

  const position = (a: Element, b: Element) => a.compareDocumentPosition(b)

  it('places most read between the Signature and recent blogs', async () => {
    getMostReadPosts.mockResolvedValue([post(3), post(1)])

    await mount()

    const signature = Array.from(container.querySelectorAll('h2')).find(
      (heading) => heading.textContent === 'Blog 1',
    )
    const mostRead = container.querySelector('#home-most-read-heading')
    const latest = container.querySelector('#home-latest-heading')
    const series = container.querySelector('[data-testid="series-shelf"]')

    expect(signature && mostRead && latest && series).toBeTruthy()
    expect(position(signature!, mostRead!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(position(mostRead!, latest!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(position(latest!, series!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('leaves no element between Signature and recent blogs when most read is empty', async () => {
    getMostReadPosts.mockResolvedValue([])

    await mount()

    expect(container.querySelector('#home-most-read-heading')).toBeNull()
    const latest = container.querySelector('section[aria-labelledby="home-latest-heading"]')
    const signature = latest?.previousElementSibling
    expect(signature).not.toBeNull()
    expect(signature?.textContent).toContain('Blog 1')
    expect(signature?.querySelector('section[aria-labelledby="home-most-read-heading"]')).toBeNull()
  })

  it('renders Signature and recent blogs while trending never settles', async () => {
    getMostReadPosts.mockReturnValue(new Promise(() => undefined))

    await mount()

    expect(container.querySelector('#home-latest-heading')).not.toBeNull()
    expect(container.textContent).toContain('Blog 1')
    expect(container.querySelector('[data-testid="series-shelf"]')).not.toBeNull()
    expect(container.querySelector('#home-most-read-heading')).toBeNull()
  })
})

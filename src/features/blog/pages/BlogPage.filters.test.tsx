// @vitest-environment jsdom

/**
 * /blog and its filters through the real page, hook and toolbar. The service is mocked at the
 * `getBlogService` boundary; the topic list is the real `usePublicTopics`.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core'
import theme from '../../../theme/horizon'
import BlogPage from './BlogPage'

/* The page asks who is signed in for the feed tabs; these tests are about the archive, as a guest. */
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ status: 'unauthenticated' }),
}))

const service = vi.hoisted(() => ({
  getPublishedArchivePosts: vi.fn(),
  getPopularTags: vi.fn(),
  getPublicTopics: vi.fn(),
  getPublicTopic: vi.fn(),
}))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.mock('../../series/components/SeriesShelf', () => ({
  default: () => <div data-testid="series-shelf" />,
}))

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

const summary = (id: number, language: 'en' | 'vi' | null = 'en') => ({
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

const topics = [
  { id: 1, slug: 'engineering', name: 'Engineering', description: '', postCount: 5, hidden: false },
  { id: 2, slug: 'design', name: 'Design', description: '', postCount: 2, hidden: false },
  { id: 3, slug: 'empty', name: 'Empty', description: '', postCount: 0, hidden: false },
]

let container: HTMLDivElement
let root: Root

const Where = () => {
  const { search } = useLocation()
  return <output data-testid="where">{search}</output>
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
        <MemoryRouter key={path} initialEntries={[path]}>
          <Where />
          <BlogPage />
        </MemoryRouter>
      </ChakraProvider>,
    )
  })
  await settle()
}

const select = (label: string): HTMLSelectElement => {
  const labelNode = Array.from(container.querySelectorAll<HTMLLabelElement>('label')).find(
    (node) => node.textContent === label,
  )
  return document.getElementById(labelNode!.getAttribute('for')!) as HTMLSelectElement
}

const optionLabels = (el: HTMLSelectElement) =>
  Array.from(el.querySelectorAll('option')).map((option) => option.textContent)

const lastOptions = () => {
  const { calls } = service.getPublishedArchivePosts.mock
  return calls[calls.length - 1][0]
}

beforeEach(() => {
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  service.getPublishedArchivePosts.mockReset().mockResolvedValue({
    posts: [summary(1), summary(2)],
    page: 1,
    limit: 10,
    total: 2,
    grouped: true,
    sort: 'latest',
  })
  service.getPopularTags.mockReset().mockResolvedValue([])
  service.getPublicTopics.mockReset().mockResolvedValue(topics)
  service.getPublicTopic.mockReset().mockRejectedValue(new ApiError('Topic not found', 404))
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('BlogPage filters', () => {
  it('offers Any topic and the topics with blogs', async () => {
    await open('/blog')

    expect(optionLabels(select('Filter by topic'))).toEqual(['Any topic', 'Engineering', 'Design'])
    expect(optionLabels(select('Filter by language'))).toEqual([
      'Any language',
      'English only',
      'Vietnamese only',
    ])
    expect(optionLabels(select('Sort blogs'))).toEqual(['Newest first', 'Most read'])
  })

  it('shows an applied unknown slug as the selected topic', async () => {
    await open('/blog?topic=no-such-topic')

    const topic = select('Filter by topic')
    expect(lastOptions().topic).toBe('no-such-topic')
    expect(topic.value).toBe('no-such-topic')
    expect(optionLabels(topic)).toContain('no-such-topic')
    expect(container.textContent).toContain('Topic: no-such-topic')
  })

  it('makes one topic-route call for a deep link to an offered topic', async () => {
    await open('/blog?topic=engineering')

    expect(service.getPublicTopics).toHaveBeenCalledTimes(1)
    expect(service.getPublicTopic).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Topic: Engineering')
  })

  it('asks for the detail only after the list, and only for a topic it does not offer', async () => {
    await open('/blog?topic=no-such-topic')

    expect(service.getPublicTopics).toHaveBeenCalledTimes(1)
    expect(service.getPublicTopic).toHaveBeenCalledTimes(1)
    expect(service.getPublicTopic).toHaveBeenCalledWith('no-such-topic')
    expect(service.getPublicTopics.mock.invocationCallOrder[0]).toBeLessThan(
      service.getPublicTopic.mock.invocationCallOrder[0],
    )
  })

  it('falls back to the detail call when the topic list fails', async () => {
    service.getPublicTopics.mockReset().mockRejectedValue(new ApiError('Too many requests', 429))

    await open('/blog?topic=engineering')

    expect(service.getPublicTopics).toHaveBeenCalledTimes(1)
    expect(service.getPublicTopic).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Topic: engineering')
  })

  it('names an applied hidden topic from its detail', async () => {
    service.getPublicTopic.mockResolvedValue({
      ...topics[0],
      slug: 'secret',
      name: 'Secret Lab',
      hidden: true,
    })

    await open('/blog?topic=secret')

    expect(select('Filter by topic').value).toBe('secret')
    expect(container.textContent).toContain('Topic: Secret Lab')
    expect(
      container.querySelector('button[aria-label="Remove the Secret Lab topic filter"]'),
    ).not.toBeNull()
  })

  it('shows the most-read fallback notice', async () => {
    await open('/blog?sort=most_read')

    expect(lastOptions().sort).toBe('most_read')
    const notice = Array.from(container.querySelectorAll('[role="status"]')).find((node) =>
      node.textContent?.includes('Most read isn'),
    )
    expect(notice?.textContent).toBe(
      "Most read isn't available right now, so the newest blogs come first.",
    )
    // The control keeps the reader's choice, the list says what it is.
    expect(select('Sort blogs').value).toBe('most_read')
    expect(
      container.querySelector('#blog-results-heading')?.previousElementSibling?.textContent,
    ).toBe('Latest blogs')
  })

  it('keeps the fallback notice region mounted and fills only its text', async () => {
    await open('/blog')
    const before = Array.from(container.querySelectorAll('[role="status"]'))
    expect(before.length).toBeGreaterThan(0)
    expect(before.some((node) => node.textContent?.includes('Most read isn'))).toBe(false)

    await act(async () => {
      const el = select('Sort blogs')
      el.value = 'most_read'
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()

    const after = Array.from(container.querySelectorAll('[role="status"]'))
    expect(before.every((node) => after.includes(node))).toBe(true)
    expect(
      after.some(
        (node) =>
          node.textContent ===
          "Most read isn't available right now, so the newest blogs come first.",
      ),
    ).toBe(true)
  })

  it('labels the results Most read only when the backend applied most_read', async () => {
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [summary(1)],
      page: 1,
      limit: 10,
      total: 1,
      grouped: true,
      sort: 'most_read',
    })

    await open('/blog?sort=most_read')

    expect(
      container.querySelector('#blog-results-heading')?.previousElementSibling?.textContent,
    ).toBe('Most read')
    expect(container.textContent).not.toContain("Most read isn't available")
  })

  it('labels the results once as search results during a keyword search', async () => {
    await open('/blog?q=indexes')

    const heading = container.querySelector('#blog-results-heading')
    expect(heading?.textContent).toBe('Search results')
    // The eyebrow says how they are ordered instead of repeating the heading.
    expect(heading?.previousElementSibling?.textContent).toBe('Best matches')
  })

  it('replaces sort with a note during a search', async () => {
    await open('/blog?q=indexes&sort=most_read')

    expect(
      Array.from(container.querySelectorAll('label')).some((l) => l.textContent === 'Sort blogs'),
    ).toBe(false)
    expect(container.querySelector('[data-sort-note]')?.textContent).toBe('Sorted by relevance')
    expect(lastOptions().sort).toBeUndefined()
    expect(container.textContent).not.toContain("Most read isn't available")
    expect(container.querySelector('h2#blog-results-heading')?.textContent).toBe('Search results')
  })

  it('hides the Series shelf while a topic filter is active', async () => {
    await open('/blog')
    expect(container.querySelector('[data-testid="series-shelf"]')).not.toBeNull()

    for (const path of ['/blog?topic=engineering', '/blog?language=vi', '/blog?sort=most_read']) {
      await open(path)
      expect(container.querySelector('[data-testid="series-shelf"]'), path).toBeNull()
    }
  })

  it('titles a filtered list and lists its chips', async () => {
    await open('/blog?topic=engineering&language=vi')

    expect(container.querySelector('h2#blog-results-heading')?.textContent).toBe('Filtered blogs')
    expect(container.textContent).toContain('Topic: Engineering')
    expect(container.textContent).toContain('Language: Vietnamese only')
    expect(
      container.querySelector('button[aria-label="Remove the language filter"]'),
    ).not.toBeNull()
  })

  it('draws no language divider under a language filter', async () => {
    window.localStorage.setItem('horizon_blog_language_priority', 'vi')
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [summary(1, 'vi'), summary(2, 'en')],
      page: 1,
      limit: 10,
      total: 2,
      grouped: true,
      languagePriority: 'vi',
      sort: 'latest',
    })

    await open('/blog?language=vi')

    expect(container.querySelector('[data-language-divider]')).toBeNull()
  })

  it('changes the URL when a select changes, and Clear all removes the filters', async () => {
    await open('/blog?topic=engineering&language=vi&sort=most_read')

    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe(
      '?topic=engineering&language=vi&sort=most_read',
    )
    const clear = Array.from(container.querySelectorAll('button')).find(
      (node) => node.textContent === 'Clear all filters',
    )!
    await act(async () => clear.click())
    await settle()

    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe('')
    expect(select('Filter by topic').value).toBe('')
  })

  it('says to clear the filters when a topic filter matches nothing', async () => {
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [],
      page: 1,
      limit: 10,
      total: 0,
      grouped: true,
    })

    await open('/blog?topic=engineering')

    expect(container.textContent).toContain('Try a broader phrase, or clear the filters.')
    expect(container.textContent).toContain('Clear all filters')
  })

  it('keeps the filter bar usable when the topic list fails', async () => {
    service.getPublicTopics.mockRejectedValue(new Error('boom'))

    await open('/blog')

    expect(optionLabels(select('Filter by topic'))).toEqual(['Any topic'])
    expect(select('Filter by language')).toBeDefined()
    expect(select('Sort blogs').disabled).toBe(false)
    expect(container.querySelector('#blog-results-heading')).not.toBeNull()
  })
})

describe('BlogPage changing a filter in place', () => {
  const change = async (el: HTMLSelectElement, value: string) => {
    await act(async () => {
      el.value = value
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  it('writes the URL and does not claim a stale sort while the new list loads', async () => {
    await open('/blog')
    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe('')

    let release: (value: unknown) => void = () => undefined
    service.getPublishedArchivePosts.mockReturnValue(
      new Promise((resolve) => {
        release = resolve
      }),
    )

    await change(select('Sort blogs'), 'most_read')

    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe('?sort=most_read')
    // The previous answer said `latest`; it must not read as a most-read fallback.
    expect(container.textContent).not.toContain("Most read isn't available")

    await act(async () => {
      release({ posts: [summary(1)], page: 1, limit: 10, total: 1, grouped: true, sort: 'latest' })
    })
    await settle()
    expect(container.textContent).toContain("Most read isn't available")

    await change(select('Filter by topic'), 'design')
    await settle()
    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe(
      '?sort=most_read&topic=design',
    )
    expect(lastOptions()).toMatchObject({ topic: 'design', sort: 'most_read' })

    await change(select('Filter by language'), 'vi')
    await settle()
    expect(container.querySelector('[data-testid="where"]')?.textContent).toContain('language=vi')
    expect(lastOptions().language).toBe('vi')

    await change(select('Filter by topic'), '')
    await settle()
    expect(container.querySelector('[data-testid="where"]')?.textContent).not.toContain('topic=')
  })
})

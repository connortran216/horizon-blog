import { ChakraProvider } from '@chakra-ui/react'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import type { PostLanguage } from '../../../core/types/blog.types'
import theme from '../../../theme/horizon'
import type { FeedPage } from '../../feed/feed.types'
import type { FeedTab } from '../../feed/feedQuery.logic'

const post = (id: number, language: PostLanguage | null = null): BlogPostSummary => ({
  id: String(id),
  title: `Blog ${id}`,
  excerpt: `Blog ${id} excerpt`,
  author: { id: 7, username: 'Sample Author' },
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
  readingTime: 5,
  tags: ['sample'],
  status: 'published',
  slug: String(id),
  language,
})

const archive = {
  searchInput: '',
  setSearchInput: vi.fn(),
  query: '',
  posts: [] as BlogPostSummary[],
  popularTags: [],
  loading: false,
  tagsLoading: false,
  error: null as string | null,
  tagsError: null as string | null,
  page: 1,
  totalPages: 1,
  total: 0,
  activeTags: [] as string[],
  hasActiveFilters: false,
  topic: undefined,
  language: undefined,
  sort: 'latest' as const,
  appliedSort: undefined,
  sortApplies: true,
  languageDivider: { kind: 'none' as const },
  setTopic: vi.fn(),
  setLanguage: vi.fn(),
  setSort: vi.fn(),
  removeFacet: vi.fn(),
  setPage: vi.fn(),
  toggleTag: vi.fn(),
  clearQuery: vi.fn(),
  removeTag: vi.fn(),
  clearAllFilters: vi.fn(),
  retry: vi.fn(),
  retryTags: vi.fn(),
}

const mocks = vi.hoisted(() => ({
  useBlogArchive: vi.fn(),
  usePersonalFeed: vi.fn(),
  tab: {
    feed: 'latest' as 'latest' | 'for-you' | 'following',
    showTabs: false,
    personalReady: false,
    latestReady: true,
    select: vi.fn(),
    dropToLatest: vi.fn(),
    clearPage: vi.fn(),
  },
  personal: {
    loading: false,
    data: null as unknown,
    error: null as unknown,
    retry: vi.fn(),
    refetch: vi.fn(),
  },
}))

vi.mock('../useBlogArchive', () => ({ useBlogArchive: mocks.useBlogArchive }))
vi.mock('../../feed/useFeedTab', () => ({ useFeedTab: () => mocks.tab }))
vi.mock('../../feed/usePersonalFeed', () => ({ usePersonalFeed: mocks.usePersonalFeed }))

const BlogPage = (await import('./BlogPage')).default

const answer = (over: Partial<FeedPage> = {}): FeedPage => ({
  posts: [post(1, 'vi'), post(2, 'vi'), post(3, 'en')],
  page: 1,
  limit: 10,
  total: 3,
  languagePriority: 'vi',
  feed: 'for-you',
  personalized: true,
  ...over,
})

const as = (feed: FeedTab, over: Partial<typeof mocks.personal> = {}) => {
  mocks.tab.feed = feed
  mocks.tab.showTabs = true
  mocks.tab.personalReady = true
  mocks.tab.latestReady = feed === 'latest'
  Object.assign(mocks.personal, over)
}

const render = () =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter initialEntries={['/blog']}>
          <BlogPage />
        </MemoryRouter>
      </ChakraProvider>,
    ),
  ).window.document

const sequence = (doc: Document) =>
  Array.from(doc.querySelectorAll('[data-blog-result], [data-language-divider]')).map((node) =>
    node.hasAttribute('data-language-divider') ? 'divider' : node.getAttribute('data-blog-result'),
  )

beforeEach(() => {
  mocks.tab.feed = 'latest'
  mocks.tab.showTabs = false
  mocks.tab.personalReady = false
  mocks.tab.latestReady = true
  Object.assign(mocks.personal, { loading: false, data: null, error: null })
  mocks.useBlogArchive.mockReset().mockReturnValue({ ...archive, posts: [post(41)], total: 1 })
  mocks.usePersonalFeed.mockReset().mockImplementation(() => mocks.personal)
})

describe('BlogPage feed tabs', () => {
  it("shows no tabs to a guest and keeps today's list", () => {
    const doc = render()

    expect(doc.querySelector('[role="tablist"]')).toBeNull()
    expect(doc.querySelector('input[placeholder^="Search blogs"]')).not.toBeNull()
    expect(sequence(doc)).toEqual(['41'])
    expect(mocks.useBlogArchive).toHaveBeenLastCalledWith(10, { enabled: true })
    expect(mocks.usePersonalFeed).toHaveBeenLastCalledWith(
      expect.objectContaining({ feed: null, enabled: false }),
    )
  })

  it('shows three tabs to a signed-in reader on Latest, with Latest requests on', () => {
    mocks.tab.showTabs = true
    mocks.tab.personalReady = true
    const doc = render()

    expect(Array.from(doc.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent)).toEqual([
      'Latest',
      'For you',
      'Following',
    ])
    expect(doc.querySelector('input[placeholder^="Search blogs"]')).not.toBeNull()
    expect(mocks.useBlogArchive).toHaveBeenLastCalledWith(10, { enabled: true })
  })

  it('hides filters and the Series shelf on For you, and stands Latest down', () => {
    as('for-you', { data: answer() })
    const doc = render()

    expect(doc.querySelector('[role="tablist"]')).not.toBeNull()
    expect(doc.querySelector('input[placeholder^="Search blogs"]')).toBeNull()
    expect(doc.body.textContent).not.toContain('Any topic')
    expect(doc.body.textContent).not.toContain('View all series')
    expect(mocks.useBlogArchive).toHaveBeenLastCalledWith(10, { enabled: false })
    expect(mocks.usePersonalFeed).toHaveBeenLastCalledWith(
      expect.objectContaining({ feed: 'for-you', page: 1, limit: 10, enabled: true }),
    )
  })

  it('renders the personal list with pagination and its headings', () => {
    as('following', {
      data: answer({
        feed: 'following',
        personalized: undefined,
        hasFollows: true,
        posts: Array.from({ length: 10 }, (_unused, index) => post(index + 1, 'vi')),
        total: 25,
      }),
    })
    const doc = render()

    expect(doc.querySelector('h2')?.textContent).toBe('From writers you follow')
    expect(doc.body.textContent).toContain('Your feed')
    expect(sequence(doc)).toHaveLength(10)
    expect(doc.querySelector('nav[aria-label="Blog pagination"]')).not.toBeNull()
  })

  it('uses the For you heading', () => {
    as('for-you', { data: answer() })

    expect(render().querySelector('h2')?.textContent).toBe('For you')
  })

  it('renders no divider for a personalised For you', () => {
    as('for-you', { data: answer({ personalized: true }) })

    expect(sequence(render())).toEqual(['1', '2', '3'])
  })

  it('applies the divider to Following and to an unpersonalised For you', () => {
    as('following', {
      data: answer({ feed: 'following', personalized: undefined, hasFollows: true }),
    })
    expect(sequence(render())).toEqual(['1', '2', 'divider', '3'])

    as('for-you', { data: answer({ personalized: false }) })
    expect(sequence(render())).toEqual(['1', '2', 'divider', '3'])
  })

  it('shows the choose-topics notice above the plain list when not personalised', () => {
    as('for-you', { data: answer({ personalized: false }) })
    const doc = render()

    expect(doc.body.textContent).toContain('Choose topics you like and For you puts them first.')
    expect(
      Array.from(doc.querySelectorAll('button')).some((b) => b.textContent === 'Choose topics'),
    ).toBe(true)
    expect(sequence(doc).length).toBeGreaterThan(0)
  })

  it('keeps the notice out of a personalised For you but its status region mounted', () => {
    as('for-you', { data: answer({ personalized: true }) })
    const doc = render()

    expect(doc.body.textContent).not.toContain('Choose topics you like')
    expect(doc.querySelectorAll('[role="status"]').length).toBeGreaterThan(0)
  })

  it('shows the no-follows state on Following', () => {
    as('following', {
      data: answer({
        feed: 'following',
        personalized: undefined,
        hasFollows: false,
        posts: [],
        total: 0,
      }),
    })
    const doc = render()

    expect(doc.body.textContent).toContain('No blogs from writers you follow yet.')
    expect(doc.querySelector('a[href="/blog"]')?.textContent).toBe('Browse blogs')
    expect(doc.querySelector('nav[aria-label="Blog pagination"]')).toBeNull()
  })

  it('shows the nothing-new state when the followed writers have no posts', () => {
    as('following', {
      data: answer({
        feed: 'following',
        personalized: undefined,
        hasFollows: true,
        posts: [],
        total: 0,
      }),
    })

    expect(render().body.textContent).toContain('No new blogs from writers you follow yet.')
  })

  it('shows skeletons while a personal list loads, with the tabs in place', () => {
    as('for-you', { loading: true })
    const doc = render()

    expect(doc.querySelector('[role="tablist"]')).not.toBeNull()
    expect(doc.querySelector('[aria-label="this list"]')).not.toBeNull()
    expect(sequence(doc)).toEqual([])
  })

  it('shows a failure with Try again, not an empty list', () => {
    as('for-you', { error: { kind: 'error' } })
    const doc = render()

    expect(doc.body.textContent).toContain('We could not load this list.')
    expect(doc.body.textContent).toContain('This list could not load right now.')
    expect(doc.body.textContent).toContain('Try to load this list again')
    expect(doc.body.textContent).not.toContain('No blogs yet')
  })

  it('tells a rate-limited reader to wait', () => {
    as('following', { error: { kind: 'rate-limited', retryAfterMs: 3000 } })

    expect(render().body.textContent).toContain('Wait a moment, then try again.')
  })
})

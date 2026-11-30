// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { AuthStatus } from '../../../core/types/auth.types'
import theme from '../../../theme/horizon'
import { followStore } from '../../follow/followStore'
import BlogDetailPage from './BlogDetailPage'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 2 },
  status: AuthStatus.AUTHENTICATED,
}

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => auth,
}))

const api = vi.hoisted(() => ({
  followApi: { getFollowState: vi.fn(), follow: vi.fn(), unfollow: vi.fn() },
}))

vi.mock('../../follow/follow.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../follow/follow.api')>()),
  followApi: api.followApi,
}))

const service = vi.hoisted(() => ({
  getPublicAuthorProfile: vi.fn(),
  getPublicAuthorPosts: vi.fn(),
  getRelatedPosts: vi.fn().mockResolvedValue([]),
  invalidatePublicAuthorProfile: vi.fn(),
}))

vi.mock('../../../core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../core')>()),
  getBlogService: () => service,
}))

vi.mock('../useBlogPostDetail', () => ({
  useBlogPostDetail: () => ({
    post: {
      id: 76,
      title: 'Article with a follow button',
      content_markdown: 'Body',
      content_json: '',
      status: 'published',
      user_id: 1,
      created_at: '2026-06-06T00:00:00Z',
      updated_at: '2026-06-06T00:00:00Z',
      owner: { id: 1, name: 'Horizon Author' },
    },
    loading: false,
    emptyStateMessage: 'No post',
  }),
}))

vi.mock('../../media/useResolvedMarkdown', () => ({
  useResolvedMarkdown: () => 'Body',
  useResolvedMarkdownMedia: () => ({ content: 'Body', sources: {} }),
}))

vi.mock('../../reader-interactions/useReaderSession', () => ({
  useReaderSession: () => ({
    sessionId: null,
    handleReadingProgressChange: vi.fn(),
    handleContentClick: vi.fn(),
  }),
}))

vi.mock('../../reader-interactions/useReaderInteractions', () => ({
  useReaderInteractions: () => ({
    state: null,
    isHeartLoading: false,
    isShareLoading: false,
    toggleHeart: vi.fn(),
    share: vi.fn(),
  }),
}))

vi.mock('../../series/useSeriesContext', () => ({ useSeriesContext: () => null }))
vi.mock('../../comments/components/CommentSection', () => ({ default: () => null }))

const page = (
  <MemoryRouter>
    <ChakraProvider theme={theme}>
      <LanguagePriorityProvider>
        <BlogDetailPage />
      </LanguagePriorityProvider>
    </ChakraProvider>
  </MemoryRouter>
)

const render = () => renderToStaticMarkup(page)

describe('BlogDetailPage follow button', () => {
  beforeEach(() => {
    auth.user = { id: 2 }
    auth.status = AuthStatus.AUTHENTICATED
    followStore.reset()
    api.followApi.getFollowState
      .mockReset()
      .mockResolvedValue({ user_id: 1, following: false, follower_count: 5 })
    api.followApi.follow
      .mockReset()
      .mockResolvedValue({ user_id: 1, following: true, follower_count: 6 })
    service.getPublicAuthorProfile
      .mockReset()
      .mockResolvedValue({ id: 1, name: 'Horizon Author', follower_count: 5 })
    service.getPublicAuthorPosts
      .mockReset()
      .mockResolvedValue({ posts: [], page: 1, limit: 3, total: 0 })
  })

  afterEach(() => followStore.bindViewer(null))

  it('hides Follow on your own post', () => {
    auth.user = { id: 1 }

    expect(render()).not.toContain('Follow Horizon Author')
  })

  it("shows Follow for another author's post", () => {
    const markup = render()

    expect(markup).toContain('aria-label="Follow Horizon Author"')
    expect(markup.indexOf('Follow Horizon Author')).toBeLessThan(
      markup.indexOf('Loading the article'),
    )
  })

  it('shows the sign-in link to a guest', () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED

    expect(render()).toContain('aria-label="Sign in to follow Horizon Author"')
  })

  it('renders the header button and the end block for the same author', () => {
    const markup = render()
    const buttons = markup.match(/aria-label="Follow Horizon Author"/g) ?? []

    expect(buttons).toHaveLength(2)
    expect(markup).toContain('Written by')
    expect(markup.indexOf('Written by')).toBeGreaterThan(markup.indexOf('Loading the article'))
  })

  it('hides Follow in both places on your own post but keeps the block', () => {
    auth.user = { id: 1 }
    const markup = render()

    expect(markup).not.toContain('Follow Horizon Author')
    expect(markup).toContain('Written by')
  })

  it('keeps the header button and the end block on one follow state', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const root = createRoot(container)

    await act(async () => root.render(page))
    const buttons = () =>
      Array.from(
        container.querySelectorAll<HTMLButtonElement>('button[aria-label="Follow Horizon Author"]'),
      )
    expect(buttons()).toHaveLength(2)
    expect(api.followApi.getFollowState).toHaveBeenCalledTimes(1)

    await act(async () => buttons()[1].click())

    expect(buttons().map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'true'])
    expect(api.followApi.follow).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('6 followers')

    act(() => root.unmount())
    container.remove()
  })
})

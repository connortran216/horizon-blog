import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { AuthStatus } from '../../../core/types/auth.types'
import theme from '../../../theme/horizon'
import BlogDetailPage from './BlogDetailPage'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 2 },
  status: AuthStatus.AUTHENTICATED,
}

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => auth,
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

const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <BlogDetailPage />
        </LanguagePriorityProvider>
      </ChakraProvider>
    </MemoryRouter>,
  )

describe('BlogDetailPage follow button', () => {
  beforeEach(() => {
    auth.user = { id: 2 }
    auth.status = AuthStatus.AUTHENTICATED
  })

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
})

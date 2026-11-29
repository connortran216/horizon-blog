// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../../../context/AuthContext'
import {
  LanguagePriorityProvider,
  useLanguagePriority,
} from '../../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../../core/utils/language-priority'
import theme from '../../../theme/horizon'
import BlogDetailPage from './BlogDetailPage'

const getRelatedPosts = vi.fn()

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return { ...actual, getBlogService: () => ({ getRelatedPosts }) }
})

vi.mock('../useBlogPostDetail', () => ({
  useBlogPostDetail: () => ({
    post: {
      id: 76,
      title: 'Article with related blogs',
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

let setPriority: ReturnType<typeof useLanguagePriority>['setPriority']
const Capture = () => {
  setPriority = useLanguagePriority().setPriority
  return null
}

describe('BlogDetailPage related blogs', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    getRelatedPosts.mockReset().mockResolvedValue([])
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  const mount = () =>
    act(async () =>
      root.render(
        <MemoryRouter>
          <ChakraProvider theme={theme}>
            <AuthProvider>
              <LanguagePriorityProvider>
                <Capture />
                <BlogDetailPage />
              </LanguagePriorityProvider>
            </AuthProvider>
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )

  it('asks related posts with the preference', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')

    await mount()

    expect(getRelatedPosts).toHaveBeenCalledWith('76', 3, 'vi')

    getRelatedPosts.mockClear()
    await act(async () => setPriority('en'))
    expect(getRelatedPosts).toHaveBeenCalledWith('76', 3, 'en')
  })

  it('asks related posts exactly as before for both', async () => {
    await mount()

    expect(getRelatedPosts).toHaveBeenCalledWith('76', 3)
  })
})

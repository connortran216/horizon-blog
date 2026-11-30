// @vitest-environment jsdom

/**
 * E3-FE-02: the reading page keeps lifting the first image of the body as its cover, whatever
 * `cover_media_id` the post carries. The chosen cover is for cards, the publish preview and
 * the social image.
 */

import { readFileSync } from 'node:fs'

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { AuthProvider } from '../../../context/AuthContext'
import BlogDetailPage from './BlogDetailPage'

vi.mock('../useBlogPostDetail', () => ({
  useBlogPostDetail: () => ({
    post: {
      id: 76,
      title: 'Cover rule',
      content_markdown: '![a](media://3)\n\nText',
      cover_media_id: 9,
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
  useResolvedMarkdown: () => '![a](https://cdn.example.com/three.png)\n\nText',
  useResolvedMarkdownMedia: () => ({
    content: '![a](https://cdn.example.com/three.png)\n\nText',
    sources: {},
  }),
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

vi.mock('../../series/useSeriesContext', () => ({
  useSeriesContext: () => null,
}))

vi.mock('../../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core')>()
  return {
    ...actual,
    getBlogService: () => ({
      getRelatedPosts: vi.fn().mockResolvedValue([]),
    }),
  }
})

// The crash under test: a comment that throws while rendering, not a request
// that fails. `useBlogComments` already contains the latter.
const swallowRethrow = (event: ErrorEvent) => event.preventDefault()

describe('BlogDetailPage cover', () => {
  let container: HTMLDivElement
  let root: Root
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    // React reports the caught error on console.error; that is the boundary
    // working, not the test failing, so it is kept out of the run's output.
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    // React's development build re-throws a caught render error inside a
    // synthetic event so DevTools can pause on it; jsdom would otherwise
    // report that as an uncaught error on the virtual console.
    window.addEventListener('error', swallowRethrow)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    window.removeEventListener('error', swallowRethrow)
    act(() => root.unmount())
    container.remove()
    consoleError.mockRestore()
  })

  it('lifts the first image as the cover and ignores cover_media_id', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <ChakraProvider theme={theme}>
            <AuthProvider>
              <BlogDetailPage />
            </AuthProvider>
          </ChakraProvider>
        </MemoryRouter>,
      )
    })

    const images = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))
    // Media 3 (the first image) is the cover, lifted once and no longer in the body ...
    expect(images.filter((src) => src === 'https://cdn.example.com/three.png')).toHaveLength(1)
    // ... and media 9 (the chosen cover for cards) is never resolved or drawn here.
    expect(images.filter((src) => src?.includes('nine'))).toHaveLength(0)
    expect(container.textContent).toContain('Loading the article cover')
  })

  it('does not read cover_media_id in the reader files (static guard beside the render)', () => {
    for (const file of ['../articleCoverImage.logic.ts', './BlogDetailPage.tsx']) {
      expect(readFileSync(new URL(file, import.meta.url), 'utf8')).not.toContain('cover_media_id')
    }
  })
})

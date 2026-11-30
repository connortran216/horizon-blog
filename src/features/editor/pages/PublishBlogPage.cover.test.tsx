// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import type { BlogPostSummary } from '../../../core'
import theme from '../../../theme/horizon'
import PublishBlogPage from './PublishBlogPage'

const auth = vi.hoisted(() => ({ user: { id: 3, username: 'reader' } }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))

const editor = vi.hoisted(() => ({
  loadEditablePost: vi.fn(),
  publish: vi.fn(),
  schedule: vi.fn(),
}))
vi.mock('../editor-post.service', () => ({ getEditorPostService: () => editor }))

const series = vi.hoisted(() => ({ listOwned: vi.fn(), assignPost: vi.fn() }))
vi.mock('../../series/series.dependencies', () => ({ getSeriesService: () => series }))

const cover = vi.hoisted(() => ({ setPostCover: vi.fn() }))
vi.mock('../cover.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../cover.api')>()),
  setPostCover: cover.setPostCover,
}))

vi.mock('../../media/media.api', () => ({ resolveMediaSources: vi.fn().mockResolvedValue({}) }))

vi.mock('../components/PublishBlogPreviewCard', () => ({
  default: ({ blog }: { blog: BlogPostSummary }) => (
    <output data-testid="preview-cover">{blog.featuredImage ?? 'none'}</output>
  ),
}))

const draft = {
  id: 76,
  title: 'Postgres locks',
  content_markdown: '![a](media://4)\n\n![b](media://5)\n\nHow row locks behave.',
  content_json: '{}',
  status: 'draft',
  user_id: 3,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
  cover_media_id: null,
}

describe('PublishBlogPage cover', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    editor.loadEditablePost.mockReset().mockResolvedValue(draft)
    editor.publish.mockReset().mockResolvedValue({ id: '76' })
    editor.schedule.mockReset().mockResolvedValue(draft)
    series.listOwned.mockReset().mockResolvedValue([])
    series.assignPost.mockReset().mockResolvedValue(undefined)
    cover.setPostCover.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const Where = () => {
    const location = useLocation()
    return <output data-testid="where">{location.pathname + location.search}</output>
  }

  const mount = async (path = '/blog-editor/publish?id=76') => {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <ChakraProvider theme={theme}>
            <Routes>
              <Route path="/blog-editor/publish" element={<PublishBlogPage />} />
              <Route path="*" element={null} />
            </Routes>
            <Where />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
  }

  const previewCover = () => container.querySelector('[data-testid="preview-cover"]')?.textContent
  const radio = (value: string) =>
    container.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!
  const button = (label: string) =>
    [...container.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(label))!

  it('shows the chosen cover in the landing preview after saving', async () => {
    cover.setPostCover.mockResolvedValue({ postId: 76, coverMediaId: 5, coverImage: 'media://5' })
    await mount()
    expect(previewCover()).toBe('media://4')

    await act(async () => radio('5').click())

    expect(cover.setPostCover).toHaveBeenCalledWith(76, 5, { signal: expect.any(AbortSignal) })
    expect(previewCover()).toBe('media://5')
    expect(container.textContent).toContain('Cover saved.')
  })

  it('goes back to the first image when the default option is chosen', async () => {
    editor.loadEditablePost.mockResolvedValue({ ...draft, cover_media_id: 5 })
    cover.setPostCover.mockResolvedValue({
      postId: 76,
      coverMediaId: null,
      coverImage: 'media://4',
    })
    await mount()
    expect(previewCover()).toBe('media://5')

    await act(async () => radio('').click())

    expect(cover.setPostCover.mock.calls[0][1]).toBeNull()
    expect(previewCover()).toBe('media://4')
  })

  it('keeps the previous cover and says so when the save fails', async () => {
    cover.setPostCover.mockRejectedValue(new ApiError('boom', 500))
    await mount()

    await act(async () => radio('5').click())

    expect(previewCover()).toBe('media://4')
    expect(container.textContent).toContain('Cover could not be saved.')
  })

  it('leaves for the profile on 404 Post not found, like the page load failure', async () => {
    cover.setPostCover.mockRejectedValue(new ApiError('Post not found', 404))
    await mount()

    await act(async () => radio('5').click())

    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe('/profile/reader')
  })

  it('keeps the series field and publish flow unchanged', async () => {
    await mount()

    expect(container.textContent).toContain('Series')
    expect(container.textContent).toContain('Standalone blog')
    expect(container.textContent).toContain('Manage Series')

    await act(async () => button('Publish now').click())

    expect(series.assignPost).toHaveBeenCalledTimes(1)
    expect(editor.publish).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe(
      '/blog-editor/published?id=76',
    )
  })

  it('keeps keyboard focus on the radio while the choice is saving', async () => {
    let finish!: (value: unknown) => void
    cover.setPostCover.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await mount()
    const target = radio('5')
    target.focus()

    await act(async () => target.click())

    expect(target.disabled).toBe(false)
    expect(document.activeElement).toBe(target)
    await act(async () => finish({ postId: 76, coverMediaId: 5, coverImage: 'media://5' }))
    expect(document.activeElement).toBe(target)
  })

  it('never calls the cover endpoint on load', async () => {
    await mount()

    expect(cover.setPostCover).not.toHaveBeenCalled()
  })
})

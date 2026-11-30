// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import theme from '../../../theme/horizon'
import PublishBlogPage from './PublishBlogPage'

const auth = vi.hoisted(() => ({ user: { id: 3, username: 'reader' } }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))

const editor = vi.hoisted(() => ({
  loadEditablePost: vi.fn(),
  saveDraft: vi.fn(),
  publish: vi.fn(),
  schedule: vi.fn(),
}))
vi.mock('../editor-post.service', () => ({ getEditorPostService: () => editor }))

const series = vi.hoisted(() => ({ listOwned: vi.fn(), assignPost: vi.fn() }))
vi.mock('../../series/series.dependencies', () => ({ getSeriesService: () => series }))

const suggestions = vi.hoisted(() => ({ requestSuggestions: vi.fn() }))
vi.mock('../suggestions/suggestions.api', () => ({
  requestSuggestions: suggestions.requestSuggestions,
}))

const draft: PublicPostRecord = {
  id: 76,
  title: 'Worker threads',
  content_markdown: 'Sizing a pool.',
  content_json: '{}',
  status: 'draft',
  user_id: 3,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
  tags: [{ id: 1, name: 'go' }],
}

const answer = {
  tags: [
    { name: 'Concurrency', existing: true },
    { name: 'pools', existing: false },
  ],
  description: 'How to size a worker pool.',
}

const withDescription = `How to size a worker pool.\n\n${draft.content_markdown}`

describe('PublishBlogPage suggestions', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    editor.loadEditablePost.mockReset().mockResolvedValue(draft)
    editor.saveDraft.mockReset().mockResolvedValue({ id: '76', post: {} })
    editor.publish.mockReset().mockResolvedValue({ id: '76' })
    editor.schedule.mockReset().mockResolvedValue(draft)
    series.listOwned.mockReset().mockResolvedValue([])
    series.assignPost.mockReset().mockResolvedValue(undefined)
    suggestions.requestSuggestions.mockReset().mockResolvedValue(answer)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const EditorStub = () => {
    const state = useLocation().state as { blog?: PublicPostRecord } | null

    return (
      <output data-testid="editor-state">
        {JSON.stringify({
          tags: state?.blog?.tags?.map((tag) => tag.name),
          markdown: state?.blog?.content_markdown,
        })}
      </output>
    )
  }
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
              <Route path="/blog-editor" element={<EditorStub />} />
              <Route path="*" element={null} />
            </Routes>
            <Where />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
  }

  const button = (label: string) =>
    [...container.querySelectorAll('button')].find(
      (b) => (b.textContent ?? '').includes(label) || b.getAttribute('aria-label') === label,
    )!
  const preview = () => container.querySelector<HTMLElement>('[aria-label^="Preview of"]')!
  const where = () => container.querySelector('[data-testid="where"]')?.textContent

  it('does not render suggestions for a published post', async () => {
    editor.loadEditablePost.mockResolvedValue({ ...draft, status: 'published' })
    await mount()

    expect(container.textContent).toContain('Publish your blog')
    expect(container.textContent).not.toContain('Suggest tags and a description')
    expect(container.textContent).not.toContain('OpenRouter')
    expect(suggestions.requestSuggestions).not.toHaveBeenCalled()
  })

  it('shows the data note and sends nothing until the button is clicked', async () => {
    await mount()

    expect(container.textContent).toContain('sent to OpenRouter')
    expect(button('Suggest tags and a description')).toBeTruthy()
    expect(suggestions.requestSuggestions).not.toHaveBeenCalled()

    await act(async () => button('Suggest tags and a description').click())

    expect(suggestions.requestSuggestions).toHaveBeenCalledTimes(1)
    expect(suggestions.requestSuggestions).toHaveBeenCalledWith(76, {
      signal: expect.any(AbortSignal),
    })
    expect(container.textContent).toContain('Tags already on Horizon')
    expect(container.textContent).toContain('New tags')
    expect(container.querySelector('[role="status"][aria-live="polite"]')).toBeTruthy()
  })

  it('moves focus to the Suggestions ready heading once the answer arrives', async () => {
    await mount()

    await act(async () => button('Suggest tags and a description').click())

    expect(document.activeElement?.tagName).toBe('H3')
    expect(document.activeElement?.textContent).toBe('Suggestions ready')
  })

  it('shows one plain line after 503, with no alert', async () => {
    suggestions.requestSuggestions.mockRejectedValue(
      new ApiError('AI suggestions are not available', 503),
    )
    await mount()

    await act(async () => button('Suggest tags and a description').click())

    expect(container.textContent).toContain("AI suggestions aren't available right now.")
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(container.textContent).not.toContain('Suggest tags and a description')
    expect(editor.saveDraft).not.toHaveBeenCalled()
  })

  it('publishes with an added tag', async () => {
    editor.loadEditablePost
      .mockResolvedValueOnce(draft)
      .mockResolvedValueOnce({ ...draft, tags: [...draft.tags!, { id: 2, name: 'pools' }] })
    await mount()
    await act(async () => button('Suggest tags and a description').click())

    expect(preview().textContent).not.toContain('pools')
    await act(async () => button('Add tag pools').click())
    expect(preview().textContent).toContain('pools')
    await act(async () => button('Publish now').click())

    expect(editor.saveDraft).toHaveBeenCalledTimes(1)
    expect(editor.publish).toHaveBeenCalledWith('76', {
      title: 'Worker threads',
      content_markdown: draft.content_markdown,
      content_json: '{}',
      tag_names: ['go', 'pools'],
    })
    expect(where()).toBe('/blog-editor/published?id=76')
  })

  it('schedules after an added description without a second save', async () => {
    editor.loadEditablePost
      .mockResolvedValueOnce(draft)
      .mockResolvedValueOnce({ ...draft, content_markdown: withDescription })
    await mount('/blog-editor/publish?id=76&mode=schedule')
    await act(async () => button('Suggest tags and a description').click())

    await act(async () => button('Add the description as the first paragraph').click())
    expect(preview().textContent).toContain('How to size a worker pool. Sizing a pool.')
    await act(async () => button('Schedule this draft').click())

    expect(editor.saveDraft).toHaveBeenCalledTimes(1)
    expect(editor.saveDraft).toHaveBeenCalledWith(
      '76',
      expect.objectContaining({ content_markdown: withDescription }),
    )
    expect(editor.schedule).toHaveBeenCalledTimes(1)
    expect(where()).toBe('/profile/reader')
  })

  it('passes the saved post to Back to editor', async () => {
    const withTag = { ...draft, tags: [...draft.tags!, { id: 2, name: 'pools' }] }
    editor.loadEditablePost
      .mockResolvedValueOnce(draft)
      .mockResolvedValueOnce(withTag)
      .mockResolvedValueOnce({ ...withTag, content_markdown: withDescription })
    await mount()
    await act(async () => button('Suggest tags and a description').click())
    await act(async () => button('Add tag pools').click())
    await act(async () => button('Add the description as the first paragraph').click())

    const back = [...container.querySelectorAll('a')].find((a) =>
      (a.textContent ?? '').includes('Back to editor'),
    )!
    await act(async () => back.click())

    expect(
      JSON.parse(container.querySelector('[data-testid="editor-state"]')?.textContent ?? '{}'),
    ).toEqual({ tags: ['go', 'pools'], markdown: withDescription })
  })

  it('keeps the series field and the cover hint beside the suggestions', async () => {
    await mount()

    expect(container.textContent).toContain('Series')
    expect(container.textContent).toContain('Add an image to the post to choose a cover.')
    expect(container.textContent).toContain('Landing page preview')
  })

  it('refuses Publish while an accept is saving, then publishes the accepted state', async () => {
    let finish!: (value: unknown) => void
    editor.saveDraft.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    editor.loadEditablePost
      .mockResolvedValueOnce(draft)
      .mockResolvedValueOnce({ ...draft, tags: [...draft.tags!, { id: 2, name: 'pools' }] })
    await mount()
    await act(async () => button('Suggest tags and a description').click())

    await act(async () => button('Add tag pools').click())
    await act(async () => button('Publish now').click())

    const publishButton = button('Publish now')
    // Not "Publishing": the button keeps its label and is only marked unavailable.
    expect(publishButton.getAttribute('aria-disabled')).toBe('true')
    expect(publishButton.textContent).not.toContain('Publishing')
    expect(editor.publish).not.toHaveBeenCalled()
    expect(series.assignPost).not.toHaveBeenCalled()
    // The click reached the guard in `submit` and was refused with a reason.
    expect(container.textContent).toContain('Wait for the change to finish saving.')

    await act(async () => finish({ id: '76' }))
    // The reason goes with the save.
    expect(container.textContent).not.toContain('Wait for the change to finish saving.')
    expect(button('Publish now').getAttribute('aria-disabled')).toBeNull()
    await act(async () => button('Publish now').click())

    expect(editor.publish).toHaveBeenCalledTimes(1)
    expect(editor.publish).toHaveBeenCalledWith(
      '76',
      expect.objectContaining({ tag_names: ['go', 'pools'] }),
    )
  })

  it('sends no draft save while Publish is in flight', async () => {
    let finish!: (value: unknown) => void
    editor.publish.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await mount()
    await act(async () => button('Suggest tags and a description').click())

    await act(async () => button('Publish now').click())
    // A loading Publish button is still marked unavailable.
    expect(
      [...container.querySelectorAll('button')]
        .find((b) => (b.textContent ?? '').includes('Publishing'))
        ?.getAttribute('aria-disabled'),
    ).toBe('true')
    await act(async () => button('Add tag pools').click())
    await act(async () => button('Add the description as the first paragraph').click())
    await act(async () => button('Suggest again').click())

    expect(editor.publish).toHaveBeenCalledTimes(1)
    expect(editor.saveDraft).not.toHaveBeenCalled()
    expect(suggestions.requestSuggestions).toHaveBeenCalledTimes(1)
    await act(async () => finish({ id: '76' }))
  })
})

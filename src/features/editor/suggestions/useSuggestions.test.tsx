// @vitest-environment jsdom

import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import type { ApiSuggestions } from './suggestions.types'
import { useSuggestions, type PublishGuard } from './useSuggestions'

const auth = vi.hoisted(() => ({ user: { id: 3 } as { id: number } | null }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))

const api = vi.hoisted(() => ({ requestSuggestions: vi.fn() }))
vi.mock('./suggestions.api', () => ({ requestSuggestions: api.requestSuggestions }))

const editor = vi.hoisted(() => ({ saveDraft: vi.fn(), loadEditablePost: vi.fn() }))
vi.mock('../editor-post.service', () => ({ getEditorPostService: () => editor }))

const base: PublicPostRecord = {
  id: 76,
  title: 'Worker pools',
  content_markdown: '![hero](media://4)\n\nSizing a pool.',
  content_json: '{"legacy":true}',
  status: 'draft',
  user_id: 3,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
  tags: [{ id: 1, name: 'go' }],
  cover_media_id: 4,
}

const answer: ApiSuggestions = {
  tags: [
    { name: 'Concurrency', existing: true },
    { name: 'pools', existing: false },
  ],
  description: 'How to **size** a worker pool.',
}

type Suggestions = ReturnType<typeof useSuggestions>
let latest: Suggestions
let page: PublicPostRecord
let onPostMissing: Mock<() => void>
let guard: PublishGuard
let onSavingChange: Mock<(saving: boolean) => void>
let setCoverOnPage: (cover: number | null) => void
let setRecordMarkdown: (markdown: string) => void

const Harness = ({ id }: { id: number }) => {
  // One record per post id, so a switch of `id` moves the same hook instance to another post.
  const [records, setRecords] = useState<Record<number, PublicPostRecord>>({})
  const post = records[id] ?? { ...base, id }
  page = post
  setCoverOnPage = (cover) =>
    setRecords((current) => ({
      ...current,
      [id]: { ...(current[id] ?? { ...base, id }), cover_media_id: cover },
    }))
  setRecordMarkdown = (markdown) =>
    setRecords((current) => ({
      ...current,
      [id]: { ...(current[id] ?? { ...base, id }), content_markdown: markdown },
    }))
  latest = useSuggestions({
    post,
    guard,
    onSavingChange,
    onSaved: (update) =>
      setRecords((current) => ({ ...current, [id]: update(current[id] ?? { ...base, id }) })),
    onPostMissing,
  })

  return null
}

const deferred = <T,>() => {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

const savedAs = (markdown: string, tags: string[]): PublicPostRecord => ({
  ...base,
  content_markdown: markdown,
  tags: tags.map((name, index) => ({ id: index + 1, name })),
})

describe('useSuggestions', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    auth.user = { id: 3 }
    api.requestSuggestions.mockReset().mockResolvedValue(answer)
    editor.saveDraft.mockReset().mockResolvedValue({ id: '76', post: {} })
    editor.loadEditablePost.mockReset()
    onPostMissing = vi.fn()
    guard = { submitting: false, saving: false }
    onSavingChange = vi.fn()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  const mount = async (id = 76) => {
    await act(async () => root.render(<Harness id={id} />))
  }
  const ask = async () => act(async () => latest.ask())

  it('sends nothing until ask is called', async () => {
    await mount()

    expect(api.requestSuggestions).not.toHaveBeenCalled()
    expect(editor.saveDraft).not.toHaveBeenCalled()
    expect(latest.phase).toBe('idle')

    await ask()

    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)
    expect(api.requestSuggestions).toHaveBeenCalledWith(76, { signal: expect.any(AbortSignal) })
    expect(latest.phase).toBe('results')
    expect(latest.status).toBe('Suggestions ready.')
    expect(latest.existing).toEqual(['concurrency'])
    expect(latest.fresh).toEqual(['pools'])
    expect(latest.description).toBe('How to size a worker pool.')
  })

  it('aborts the previous request when asked again', async () => {
    const first = deferred<ApiSuggestions>()
    api.requestSuggestions.mockReturnValueOnce(first.promise)
    await mount()

    act(() => latest.ask())
    const firstSignal = (api.requestSuggestions.mock.calls[0][1] as { signal: AbortSignal }).signal
    await ask()

    expect(firstSignal.aborted).toBe(true)
    expect(latest.phase).toBe('results')
    await act(async () =>
      first.resolve({ tags: [{ name: 'stale', existing: false }], description: null }),
    )
    expect(latest.fresh).toEqual(['pools'])
  })

  it('aborts on unmount and ignores the answer', async () => {
    const pending = deferred<ApiSuggestions>()
    api.requestSuggestions.mockReturnValue(pending.promise)
    await mount()
    act(() => latest.ask())
    const signal = (api.requestSuggestions.mock.calls[0][1] as { signal: AbortSignal }).signal

    act(() => root.unmount())
    root = createRoot(container)

    expect(signal.aborted).toBe(true)
    await act(async () => pending.resolve(answer))
  })

  it('latches unavailable on 503 without a message and does not ask again', async () => {
    api.requestSuggestions.mockRejectedValue(new ApiError('AI suggestions are not available', 503))
    await mount()

    await ask()

    expect(latest.unavailable).toBe(true)
    expect(latest.error).toBeUndefined()
    await ask()
    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)
  })

  it('waits Retry-After before allowing another ask, from every entry point', async () => {
    api.requestSuggestions.mockRejectedValueOnce(new ApiError('slow down', 429, 5000))
    await mount()

    await ask()
    expect(latest.waiting).toBe(true)
    expect(latest.error?.message).toBe('Try again in 5 seconds.')

    await ask()
    await ask()
    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(4999))
    await ask()
    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(1))
    expect(latest.waiting).toBe(false)
    expect(latest.error).toBeUndefined()
    await ask()
    expect(api.requestSuggestions).toHaveBeenCalledTimes(2)
  })

  it('keeps the control and waits Retry-After on 503 busy, then clears the timer', async () => {
    api.requestSuggestions.mockRejectedValueOnce(new ApiError('busy', 503, 5000))
    await mount()

    await ask()
    expect(latest.unavailable).toBe(false)
    expect(latest.waiting).toBe(true)
    expect(latest.error?.message).toBe('AI suggestions are busy, try again shortly.')
    await ask()
    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(5000))
    expect(latest.waiting).toBe(false)
    await ask()
    expect(api.requestSuggestions).toHaveBeenCalledTimes(2)

    api.requestSuggestions.mockRejectedValueOnce(new ApiError('busy', 503, 5000))
    await ask()
    act(() => root.unmount())
    expect(vi.getTimerCount()).toBe(0)
    root = createRoot(container)
  })

  it('clears the wait timer on unmount', async () => {
    api.requestSuggestions.mockRejectedValueOnce(new ApiError('slow down', 429, 5000))
    await mount()
    await ask()
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    act(() => root.unmount())

    expect(vi.getTimerCount()).toBe(0)
    root = createRoot(container)
  })

  it('keeps the results on screen through a later 502 and offers a retry', async () => {
    await mount()
    await ask()
    api.requestSuggestions.mockRejectedValueOnce(new ApiError('Could not get suggestions', 502))

    await ask()

    expect(latest.phase).toBe('error')
    expect(latest.error?.kind).toBe('retry')
    expect(latest.hasResults).toBe(true)
    await ask()
    expect(latest.phase).toBe('results')
  })

  it('calls onPostMissing on 404 Post not found', async () => {
    api.requestSuggestions.mockRejectedValue(new ApiError('Post not found', 404))
    await mount()

    await ask()

    expect(onPostMissing).toHaveBeenCalledTimes(1)
  })

  it('adds a tag with one save and one reload and updates the post', async () => {
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(editor.saveDraft).toHaveBeenCalledTimes(1)
    expect(editor.saveDraft).toHaveBeenCalledWith('76', {
      title: 'Worker pools',
      content_markdown: base.content_markdown,
      content_json: '{"legacy":true}',
      tag_names: ['go', 'pools'],
    })
    expect(editor.loadEditablePost).toHaveBeenCalledTimes(1)
    expect(editor.loadEditablePost).toHaveBeenCalledWith('76', 3)
    expect(page.tags?.map((tag) => tag.name)).toEqual(['go', 'pools'])
    expect(latest.addedTags).toEqual(['pools'])
    // Added items stay in the list, so Undo is still there.
    expect(latest.fresh).toEqual(['pools'])
    expect(latest.status).toBe('Added tag pools.')
    expect(latest.staleNotice).toBe(false)
  })

  it('undoes an added tag with one more save', async () => {
    editor.loadEditablePost
      .mockResolvedValueOnce(savedAs(base.content_markdown, ['go', 'pools']))
      .mockResolvedValueOnce(savedAs(base.content_markdown, ['go']))
    await mount()
    await ask()
    await act(async () => latest.addTag('pools'))

    await act(async () => latest.undoTag('pools'))

    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ tag_names: ['go'] }),
    )
    expect(latest.addedTags).toEqual([])
    expect(latest.fresh).toEqual(['pools'])
  })

  it('does not save a tag the post already has or the manual field would refuse', async () => {
    api.requestSuggestions.mockResolvedValue({
      tags: [{ name: 'x'.repeat(40), existing: false }],
      description: null,
    })
    await mount()
    await ask()

    await act(async () => latest.addTag('GO'))
    await act(async () => latest.addTag('x'.repeat(40)))

    expect(editor.saveDraft).not.toHaveBeenCalled()
  })

  it('keeps a local merge and the notice when the reload fails', async () => {
    editor.loadEditablePost.mockRejectedValue(new Error('offline'))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(page.tags?.map((tag) => tag.name)).toEqual(['go', 'pools'])
    expect(page.cover_media_id).toBe(4)
    expect(latest.staleNotice).toBe(true)
    expect(latest.addedTags).toEqual(['pools'])
  })

  it('rolls back a tag when the save fails', async () => {
    editor.saveDraft.mockRejectedValue(new ApiError('boom', 500))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(editor.loadEditablePost).not.toHaveBeenCalled()
    expect(page.tags?.map((tag) => tag.name)).toEqual(['go'])
    expect(latest.addedTags).toEqual([])
    expect(latest.saveError).toBe("Couldn't save that change. Try again.")
    expect(latest.savingKey).toBeNull()
    // Nothing is stuck: a later accept works.
    editor.saveDraft.mockResolvedValue({ id: '76', post: {} })
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await act(async () => latest.addTag('pools'))
    expect(latest.saveError).toBeUndefined()
    expect(latest.addedTags).toEqual(['pools'])
  })

  it('adds and undoes the description with the exact previous markdown', async () => {
    const inserted = '![hero](media://4)\n\nHow to size a worker pool.\n\nSizing a pool.'
    editor.loadEditablePost
      .mockResolvedValueOnce(savedAs(inserted, ['go']))
      .mockResolvedValueOnce(savedAs(base.content_markdown, ['go']))
    await mount()
    await ask()

    await act(async () => latest.addDescription())

    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ content_markdown: inserted, tag_names: ['go'] }),
    )
    expect(page.content_markdown).toBe(inserted)
    expect(latest.descriptionAdded).toBe(true)
    expect(latest.status).toBe('Added the description.')

    await act(async () => latest.undoDescription())

    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ content_markdown: base.content_markdown }),
    )
    expect(page.content_markdown).toBe(base.content_markdown)
    expect(latest.descriptionAdded).toBe(false)
  })

  it('ignores a second accept while one save is pending', async () => {
    const save = deferred<{ id: string }>()
    editor.saveDraft.mockReturnValue(save.promise)
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await mount()
    await ask()

    act(() => latest.addTag('pools'))
    act(() => latest.addDescription())
    act(() => latest.addTag('concurrency'))

    expect(editor.saveDraft).toHaveBeenCalledTimes(1)
    expect(latest.savingKey).toBe('tag:pools')
    await act(async () => save.resolve({ id: '76' }))
    expect(latest.savingKey).toBeNull()
  })

  it('refuses to ask while a save is pending', async () => {
    const save = deferred<{ id: string }>()
    editor.saveDraft.mockReturnValue(save.promise)
    await mount()
    await ask()

    act(() => latest.addTag('pools'))
    await ask()

    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)
  })

  it('shows nothing of the previous post or viewer and drops a late answer after a switch', async () => {
    const late = deferred<ApiSuggestions>()
    api.requestSuggestions.mockReturnValueOnce(late.promise)
    await mount(76)
    act(() => latest.ask())

    await mount(77)
    expect(latest.phase).toBe('idle')
    await act(async () => late.resolve(answer))
    expect(latest.phase).toBe('idle')
    expect(latest.hasResults).toBe(false)

    await ask()
    expect(latest.phase).toBe('results')
    auth.user = { id: 9 }
    await mount(77)
    expect(latest.phase).toBe('idle')
    expect(latest.hasResults).toBe(false)
  })

  it('refuses to ask or accept while the page is submitting', async () => {
    await mount()
    await ask()
    guard.submitting = true

    await ask()
    await act(async () => latest.addTag('pools'))
    await act(async () => latest.addDescription())

    expect(api.requestSuggestions).toHaveBeenCalledTimes(1)
    expect(editor.saveDraft).not.toHaveBeenCalled()
    guard.submitting = false
  })

  it('reports a pending save to the page through the guard', async () => {
    const save = deferred<{ id: string }>()
    editor.saveDraft.mockReturnValue(save.promise)
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await mount()
    await ask()

    act(() => latest.addTag('pools'))
    expect(guard.saving).toBe(true)
    await act(async () => save.resolve({ id: '76' }))

    expect(guard.saving).toBe(false)
  })

  it('does not roll back a newer cover choice when the reload lands', async () => {
    const reload = deferred<PublicPostRecord>()
    editor.loadEditablePost.mockReturnValue(reload.promise)
    await mount()
    await ask()

    act(() => latest.addTag('pools'))
    await act(async () => Promise.resolve())
    act(() => setCoverOnPage(9))
    await act(async () => reload.resolve(savedAs(base.content_markdown, ['go', 'pools'])))

    expect(page.cover_media_id).toBe(9)
    expect(page.tags?.map((tag) => tag.name)).toEqual(['go', 'pools'])
  })

  it('keeps an added description through Suggest again when the text is the same', async () => {
    const inserted = `![hero](media://4)\n\nHow to size a worker pool.\n\nSizing a pool.`
    editor.loadEditablePost.mockResolvedValue(savedAs(inserted, ['go']))
    await mount()
    await ask()
    await act(async () => latest.addDescription())
    expect(latest.descriptionAdded).toBe(true)

    await ask()
    expect(latest.descriptionAdded).toBe(true)
    editor.saveDraft.mockClear()
    await act(async () => latest.addDescription())
    expect(editor.saveDraft).not.toHaveBeenCalled()

    api.requestSuggestions.mockResolvedValue({ tags: [], description: 'A different sentence.' })
    await ask()
    expect(latest.descriptionAdded).toBe(false)
  })

  it('never inserts a paragraph the body already contains', async () => {
    await mount()
    act(() => setRecordMarkdown('Intro.\n\nHow to size a worker pool.\n\nBody.'))
    await ask()

    await act(async () => latest.addDescription())

    expect(editor.saveDraft).not.toHaveBeenCalled()
    expect(latest.status).toBe('That sentence is already in the post.')
  })

  it('blocks accepts while a re-ask is loading', async () => {
    const again = deferred<ApiSuggestions>()
    await mount()
    await ask()
    api.requestSuggestions.mockReturnValueOnce(again.promise)

    act(() => latest.ask())
    await act(async () => latest.addTag('pools'))

    expect(editor.saveDraft).not.toHaveBeenCalled()
    await act(async () => again.resolve(answer))
  })

  it('undoes a description on a cover-only body to the exact previous text', async () => {
    const cover = '![hero](media://4)'
    const inserted = `${cover}\n\nHow to size a worker pool.`
    editor.loadEditablePost
      .mockResolvedValueOnce(savedAs(inserted, ['go']))
      .mockResolvedValueOnce(savedAs(cover, ['go']))
    await mount()
    act(() => setRecordMarkdown(cover))
    await ask()

    await act(async () => latest.addDescription())
    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ content_markdown: inserted }),
    )
    await act(async () => latest.undoDescription())

    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ content_markdown: cover }),
    )
    expect(page.content_markdown).toBe(cover)
  })

  it('reports a failed undo instead of removing a sentence elsewhere', async () => {
    const inserted = '![hero](media://4)\n\nHow to size a worker pool.\n\nSizing a pool.'
    editor.loadEditablePost.mockResolvedValue(savedAs(inserted, ['go']))
    await mount()
    await ask()
    await act(async () => latest.addDescription())
    act(() =>
      setRecordMarkdown('Edited elsewhere.\n\nHow to size a worker pool.\n\nSizing a pool.'),
    )
    editor.saveDraft.mockClear()

    await act(async () => latest.undoDescription())

    expect(editor.saveDraft).not.toHaveBeenCalled()
    expect(latest.saveError).toContain("Couldn't remove it")
    expect(latest.status).not.toBe('Removed the description.')
    expect(latest.descriptionAdded).toBe(true)
  })

  // The real stack carries Retry-After to here (see blog.service.retryAfter.test.ts).
  it('honours Retry-After on a 429 save and blocks accepts for the wait', async () => {
    editor.saveDraft.mockRejectedValueOnce(new ApiError('slow down', 429, 4000))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))
    expect(latest.acceptsWaiting).toBe(true)
    expect(latest.saveError).toBe('Too many changes at once. Try again in 4 seconds.')

    editor.saveDraft.mockResolvedValue({ id: '76', post: {} })
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await act(async () => latest.addTag('pools'))
    expect(editor.saveDraft).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(4000))
    expect(latest.acceptsWaiting).toBe(false)
    await act(async () => latest.addTag('pools'))
    expect(editor.saveDraft).toHaveBeenCalledTimes(2)

    editor.saveDraft.mockRejectedValueOnce(new ApiError('slow', 429, 4000))
    await act(async () => latest.undoTag('pools'))
    act(() => root.unmount())
    expect(vi.getTimerCount()).toBe(0)
    root = createRoot(container)
  })

  it('leaves for the profile when a save answers 404 Post not found', async () => {
    editor.saveDraft.mockRejectedValue(new ApiError('Post not found', 404))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(onPostMissing).toHaveBeenCalledTimes(1)
  })

  it('builds a second accept on the first one even before the next render', async () => {
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await mount()
    await ask()

    await act(async () => {
      latest.addTag('pools')
      for (let turn = 0; turn < 6; turn += 1) await Promise.resolve()
      latest.addTag('concurrency')
    })

    expect(editor.saveDraft).toHaveBeenCalledTimes(2)
    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ tag_names: ['go', 'pools', 'concurrency'] }),
    )
  })

  it('releases the guard and reports saving true then false when a save fails', async () => {
    editor.saveDraft.mockRejectedValue(new ApiError('boom', 500))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(onSavingChange.mock.calls.map(([value]) => value)).toEqual([true, false])
    expect(guard.saving).toBe(false)
  })

  it('reports saving true then false for a good save', async () => {
    editor.loadEditablePost.mockResolvedValue(savedAs(base.content_markdown, ['go', 'pools']))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(onSavingChange.mock.calls.map(([value]) => value)).toEqual([true, false])
    expect(guard.saving).toBe(false)
  })

  it('releases the guard when the page unmounts or the post changes mid-save', async () => {
    const save = deferred<{ id: string }>()
    editor.saveDraft.mockReturnValue(save.promise)
    await mount(76)
    await ask()
    act(() => latest.addTag('pools'))
    expect(guard.saving).toBe(true)

    await mount(77)
    expect(guard.saving).toBe(false)
    expect(onSavingChange).toHaveBeenLastCalledWith(false)

    editor.saveDraft.mockReturnValue(deferred<{ id: string }>().promise)
    await ask()
    act(() => latest.addTag('pools'))
    expect(guard.saving).toBe(true)
    act(() => root.unmount())
    expect(guard.saving).toBe(false)
    root = createRoot(container)
  })

  it('leaves for the profile when the reload after a save answers 404 or 403', async () => {
    for (const failure of [new ApiError('Post not found', 404), new ApiError('Forbidden', 403)]) {
      onPostMissing.mockClear()
      editor.loadEditablePost.mockRejectedValue(failure)
      await mount()
      await ask()

      await act(async () => latest.addTag('pools'))

      expect(onPostMissing).toHaveBeenCalledTimes(1)
      expect(guard.saving).toBe(false)
      act(() => root.unmount())
      root = createRoot(container)
    }
  })

  it('keeps the page on a 403 from the save itself, with an in-place error', async () => {
    editor.saveDraft.mockRejectedValue(new ApiError('Forbidden', 403))
    await mount()
    await ask()

    await act(async () => latest.addTag('pools'))

    expect(onPostMissing).not.toHaveBeenCalled()
    expect(latest.saveError).toBe("You can't change this post.")
    expect(guard.saving).toBe(false)
  })

  it('still undoes when the server hands the Markdown back with other line endings', async () => {
    const cover = '![hero](media://4)'
    const inserted = `${cover}\n\nHow to size a worker pool.`
    editor.loadEditablePost.mockResolvedValueOnce(
      savedAs(`${inserted.replace(/\n/g, '\r\n')}\r\n`, ['go']),
    )
    editor.loadEditablePost.mockResolvedValueOnce(savedAs(cover, ['go']))
    await mount()
    act(() => setRecordMarkdown(cover))
    await ask()
    await act(async () => latest.addDescription())

    await act(async () => latest.undoDescription())

    expect(editor.saveDraft).toHaveBeenLastCalledWith(
      '76',
      expect.objectContaining({ content_markdown: cover }),
    )
    expect(latest.saveError).toBeUndefined()
  })
})

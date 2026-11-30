// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { useCoverPicker } from './useCoverPicker'

const auth = vi.hoisted(() => ({ user: { id: 3 } as { id: number } | null }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))

const api = vi.hoisted(() => ({ setPostCover: vi.fn() }))
vi.mock('./cover.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./cover.api')>()),
  setPostCover: api.setPostCover,
}))

const blog = vi.hoisted(() => ({ invalidateCurrentUserPost: vi.fn() }))
vi.mock('../../core', () => ({ getBlogService: () => blog }))

const media = vi.hoisted(() => ({ resolveMediaSources: vi.fn() }))
vi.mock('../media/media.api', () => ({ resolveMediaSources: media.resolveMediaSources }))

type Picker = ReturnType<typeof useCoverPicker>
let latest: Picker
let onSaved: Mock<(coverMediaId: number | null) => void>
let onPostMissing: Mock<() => void>

const markdown = '![a](media://4)\n\n![b](media://5)'

const Probe = ({ postId, md }: { postId: number; md: string }) => {
  latest = useCoverPicker({ postId, markdown: md, coverMediaId: null, onSaved, onPostMissing })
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

describe('useCoverPicker', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    auth.user = { id: 3 }
    api.setPostCover.mockReset()
    blog.invalidateCurrentUserPost.mockReset()
    media.resolveMediaSources.mockReset().mockResolvedValue({})
    onSaved = vi.fn()
    onPostMissing = vi.fn()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  const mount = async (postId = 7, md = markdown) => {
    await act(async () => root.render(<Probe postId={postId} md={md} />))
  }

  it('sends nothing and resolves no thumbnails when the post has no images', async () => {
    await mount(7, 'plain text')

    expect(api.setPostCover).not.toHaveBeenCalled()
    expect(media.resolveMediaSources).not.toHaveBeenCalled()
    expect(latest.candidates).toEqual([])
  })

  it('saves the choice and updates the cover id', async () => {
    const save = deferred<{ postId: number; coverMediaId: number | null; coverImage: string }>()
    api.setPostCover.mockReturnValue(save.promise)
    await mount()

    act(() => latest.choose(5))
    expect(latest.value).toBe(5)
    expect(latest.saving).toBe(true)

    await act(async () => save.resolve({ postId: 7, coverMediaId: 5, coverImage: 'media://5' }))

    expect(api.setPostCover).toHaveBeenCalledWith(7, 5, { signal: expect.any(AbortSignal) })
    expect(onSaved).toHaveBeenCalledWith(5)
    expect(latest.status).toBe('saved')
    expect(latest.saving).toBe(false)
  })

  it('invalidates the cached owner copy of the post after a saved cover', async () => {
    api.setPostCover.mockResolvedValue({ postId: 7, coverMediaId: 5, coverImage: 'media://5' })
    await mount()

    await act(async () => latest.choose(5))

    expect(blog.invalidateCurrentUserPost).toHaveBeenCalledWith('7')
  })

  it('restores the previous choice when the save fails', async () => {
    api.setPostCover.mockRejectedValue(new ApiError('boom', 500))
    await mount()

    await act(async () => latest.choose(5))

    expect(latest.value).toBeNull()
    expect(latest.status).toBe('error')
    expect(latest.failure?.message).toBe('Cover could not be saved.')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('reloads candidates on 404 Media not found', async () => {
    api.setPostCover.mockRejectedValue(new ApiError('Media not found', 404))
    await mount()
    expect(media.resolveMediaSources).toHaveBeenCalledTimes(1)

    await act(async () => latest.choose(5))

    expect(latest.failure?.message).toBe('That image is no longer in this post.')
    expect(latest.candidates.map((candidate) => candidate.mediaId)).toEqual([4])
    expect(media.resolveMediaSources).toHaveBeenLastCalledWith(['4'])
    expect(latest.value).toBeNull()
  })

  it('calls onPostMissing on 404 Post not found', async () => {
    api.setPostCover.mockRejectedValue(new ApiError('Post not found', 404))
    await mount()

    await act(async () => latest.choose(4))

    expect(onPostMissing).toHaveBeenCalledTimes(1)
  })

  it('ignores a second choice while one is pending', async () => {
    const save = deferred<{ postId: number; coverMediaId: number | null; coverImage: string }>()
    api.setPostCover.mockReturnValue(save.promise)
    await mount()

    act(() => latest.choose(4))
    act(() => latest.choose(5))

    expect(api.setPostCover).toHaveBeenCalledTimes(1)
  })

  it('aborts the pending save on unmount and ignores its answer', async () => {
    const save = deferred<{ postId: number; coverMediaId: number | null; coverImage: string }>()
    api.setPostCover.mockReturnValue(save.promise)
    await mount()
    act(() => latest.choose(4))
    const signal = (api.setPostCover.mock.calls[0][2] as { signal: AbortSignal }).signal

    act(() => root.unmount())
    root = createRoot(container)
    await act(async () => save.resolve({ postId: 7, coverMediaId: 4, coverImage: 'media://4' }))

    expect(signal.aborted).toBe(true)
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('refuses every choice for the whole Retry-After wait, then clears the timer', async () => {
    api.setPostCover.mockRejectedValueOnce(new ApiError('slow down', 429, 5000))
    await mount()

    await act(async () => latest.choose(4))
    expect(latest.blocked).toBe(true)
    expect(latest.failure?.message).toBe('Too many changes at once. Try again in 5 seconds.')

    act(() => latest.choose(5))
    expect(api.setPostCover).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(4999))
    act(() => latest.choose(5))
    expect(api.setPostCover).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(1))
    expect(latest.blocked).toBe(false)
    expect(latest.failure).toBeUndefined()
    api.setPostCover.mockResolvedValue({ postId: 7, coverMediaId: 5, coverImage: 'media://5' })
    await act(async () => latest.choose(5))
    expect(api.setPostCover).toHaveBeenCalledTimes(2)
  })

  it('clears the wait timer on unmount', async () => {
    api.setPostCover.mockRejectedValueOnce(new ApiError('slow down', 429, 5000))
    await mount()
    await act(async () => latest.choose(4))
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    act(() => root.unmount())

    expect(vi.getTimerCount()).toBe(0)
    root = createRoot(container)
  })

  it('shows nothing of the previous post or viewer after a switch', async () => {
    api.setPostCover.mockRejectedValueOnce(new ApiError('boom', 500))
    await mount(7)
    await act(async () => latest.choose(4))
    expect(latest.status).toBe('error')

    await mount(8)
    expect(latest.status).toBe('idle')
    expect(latest.failure).toBeUndefined()

    await mount(7)
    auth.user = { id: 9 }
    await mount(7)
    expect(latest.status).toBe('idle')
  })

  it('shows placeholders when thumbnails cannot be resolved', async () => {
    media.resolveMediaSources.mockRejectedValue(new Error('offline'))
    await mount()

    expect(latest.thumbs?.status).toBe('ready')
    expect(latest.thumbs?.sources).toEqual({})
  })
})

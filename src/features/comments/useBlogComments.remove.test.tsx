// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import type { Comment, CommentDiscussion, CommentPage } from './comments.types'
import { useBlogComments } from './useBlogComments'

const service = vi.hoisted(() => ({
  listComments: vi.fn(),
  removeComment: vi.fn(),
  createComment: vi.fn(),
  updateComment: vi.fn(),
  updateSettings: vi.fn(),
}))
vi.mock('./comments.dependencies', () => ({ getCommentsService: () => service }))

const comment = (id: number, patch: Partial<Comment> = {}): Comment => ({
  id,
  parentId: null,
  depth: 0,
  content: `Comment ${id}`,
  author: { name: 'Lan' },
  createdAt: '2026-07-27T10:00:00Z',
  editedAt: null,
  isRemoved: false,
  replyCount: 0,
  canEdit: false,
  canRemove: true,
  canReply: true,
  ...patch,
})

const discussion: CommentDiscussion = {
  available: true,
  commentsOpen: true,
  commentCount: 5,
  canCreate: true,
  canManageComments: true,
}

const page = (comments: Comment[]): CommentPage => ({
  comments,
  pagination: { limit: 20, nextCursor: null, hasMore: false },
  discussion,
})

type Hook = ReturnType<typeof useBlogComments>
let latest: Hook

describe('useBlogComments remove', () => {
  let container: HTMLDivElement
  let root: Root
  const Probe = () => {
    latest = useBlogComments({ postId: 9 })
    return null
  }
  const mount = () => act(async () => root.render(<Probe />))
  const remove = (id: number) => act(async () => latest.removeComment(id))

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    Object.values(service).forEach((fn) => fn.mockReset())
    service.listComments.mockResolvedValue(page([comment(1, { replyCount: 2 }), comment(2)]))
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('decrements the count only without a tombstone', async () => {
    await mount()
    service.removeComment.mockResolvedValueOnce({ id: 1, isRemoved: true, retainTombstone: true })
    await remove(1)

    expect(latest.discussion?.commentCount).toBe(5)
    expect(latest.topLevel.items[0]).toMatchObject({ id: 1, isRemoved: true, content: null })

    service.removeComment.mockResolvedValueOnce({ id: 2, isRemoved: true, retainTombstone: false })
    await remove(2)

    expect(latest.discussion?.commentCount).toBe(4)
    expect(latest.topLevel.items.map((item) => item.id)).toEqual([1])
  })

  it('marks the comment removed on 409 without an error', async () => {
    await mount()
    service.removeComment.mockRejectedValueOnce(new ApiError('This comment has been removed', 409))

    await expect(remove(1)).resolves.toBeUndefined()

    expect(latest.topLevel.items[0]).toMatchObject({ id: 1, isRemoved: true, content: null })
    expect(latest.discussion?.commentCount).toBe(5)
    expect(latest.mutationError).toMatchObject({
      action: 'remove',
      kind: 'already-removed',
      message: 'This comment had already been removed.',
    })
  })

  it('reloads the first page on 404', async () => {
    await mount()
    service.removeComment.mockRejectedValueOnce(new ApiError('Comment discussion not found', 404))
    service.listComments.mockResolvedValueOnce(page([comment(2)]))

    await remove(1)

    expect(service.listComments).toHaveBeenCalledTimes(2)
    expect(latest.topLevel.items.map((item) => item.id)).toEqual([2])
    expect(latest.mutationError).toMatchObject({ action: 'remove', kind: 'gone', reloaded: true })
  })

  it('does not mark the reload as done when it fails after a 404', async () => {
    await mount()
    service.removeComment.mockRejectedValueOnce(new ApiError('Comment discussion not found', 404))
    service.listComments.mockRejectedValueOnce(new Error('offline'))

    await remove(1)

    expect(latest.mutationError).toMatchObject({ kind: 'gone', reloaded: false })
  })

  it('keeps the error and rethrows on 403', async () => {
    await mount()
    const refusal = new ApiError('You are not allowed to perform this comment action', 403)
    service.removeComment.mockRejectedValueOnce(refusal)

    await act(async () => {
      await expect(latest.removeComment(1)).rejects.toBe(refusal)
    })

    expect(latest.mutationError).toMatchObject({
      action: 'remove',
      kind: 'forbidden',
      message: "You can't remove this comment.",
    })
    expect(latest.topLevel.items.map((item) => item.id)).toEqual([1, 2])
    expect(latest.discussion?.commentCount).toBe(5)
  })

  it('keeps the error and rethrows on 429 with the wait', async () => {
    await mount()
    service.removeComment.mockRejectedValueOnce(new ApiError('slow', 429, 5000))

    await act(async () => {
      await expect(latest.removeComment(1)).rejects.toBeInstanceOf(ApiError)
    })

    expect(latest.mutationError).toMatchObject({
      kind: 'rate-limited',
      message: 'Too many changes at once. Try again in 5 seconds.',
    })
  })

  it('keeps the save error shape for other writes', async () => {
    await mount()
    service.updateComment.mockRejectedValueOnce(new Error('nope'))

    await act(async () => {
      await expect(latest.updateComment(1, 'x')).rejects.toThrow('nope')
    })

    expect(latest.mutationError).toEqual({ action: 'save', message: 'nope' })
  })
})

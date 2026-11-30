import { describe, expect, it } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { removalCopy, removalErrorState, removalKind } from './commentRemoval.logic'

describe('comment removal logic', () => {
  it('treats a removable comment the viewer cannot edit as moderation', () => {
    expect(removalKind({ canRemove: true, canEdit: false })).toBe('moderation')
  })

  it("treats the viewer's own comment as own", () => {
    expect(removalKind({ canRemove: true, canEdit: true })).toBe('own')
    expect(removalKind({ canRemove: false, canEdit: false })).toBe('own')
  })

  it('names the reader in the moderation copy and falls back without a name', () => {
    const named = removalCopy('moderation', 'Lan')
    const anonymous = removalCopy('moderation')

    expect(named.header).toBe("Remove this reader's comment?")
    expect(named.body).toContain(
      "You're the author of this post, so you can remove comments on it.",
    )
    expect(named.body).toContain(
      "Lan's comment will be hidden for everyone, and replies stay in place.",
    )
    expect(named.confirmLabel).toBe('Remove comment')
    expect(named.buttonName).toBe("Remove Lan's comment")
    expect(anonymous.body).toContain('This comment will be hidden for everyone')
    expect(anonymous.buttonName).toBe('Remove this comment')
  })

  it('keeps the existing copy for an own comment', () => {
    expect(removalCopy('own', 'Lan')).toEqual({
      header: 'Remove this comment?',
      body: 'Its text will no longer be visible. Replies remain in context when needed.',
      confirmLabel: 'Remove',
      buttonName: 'Remove',
    })
  })

  it('maps 409 to already removed', () => {
    expect(removalErrorState(new ApiError('This comment has been removed', 409))).toEqual({
      kind: 'already-removed',
      message: 'This comment had already been removed.',
    })
  })

  it('maps 404 to gone', () => {
    expect(removalErrorState(new ApiError('Comment discussion not found', 404))).toEqual({
      kind: 'gone',
      message: 'This comment is no longer here.',
    })
  })

  it('maps 403 to forbidden', () => {
    expect(removalErrorState(new ApiError('nope', 403)).message).toBe(
      "You can't remove this comment.",
    )
  })

  it('uses Retry-After for 429', () => {
    const state = removalErrorState(new ApiError('slow', 429, 7000), 1000)

    expect(state.kind).toBe('rate-limited')
    expect(state.message).toBe('Too many changes at once. Try again in 7 seconds.')
    expect(state.retryAt).toBe(8000)
  })

  it('maps 500 and status 0 to failed', () => {
    for (const error of [new ApiError('boom', 500), new ApiError('offline', 0), new Error('x')]) {
      expect(removalErrorState(error)).toEqual({
        kind: 'failed',
        message: "That comment couldn't be removed. Try again.",
      })
    }
  })
})

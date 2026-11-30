import { describe, expect, it } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import {
  FOLLOW_RETRY_AFTER_DEFAULT_MS,
  canFollow,
  followFailure,
  followFailureMessage,
  followWaitMs,
  followerLabel,
  guestFollowLocation,
  optimisticToggle,
  rollback,
  settle,
} from './follow.logic'

describe('follow logic', () => {
  it('flips following and the count by one', () => {
    expect(optimisticToggle({ following: false, followerCount: 4 })).toEqual({
      following: true,
      followerCount: 5,
    })
    expect(optimisticToggle({ following: true, followerCount: 5 })).toEqual({
      following: false,
      followerCount: 4,
    })
    expect(optimisticToggle({ following: true, followerCount: 0 }).followerCount).toBe(0)
    expect(optimisticToggle({ following: false })).toEqual({ following: true })
  })

  it('takes following and the count from the server answer', () => {
    expect(
      settle(
        { following: true, followerCount: 9 },
        { user_id: 1, following: false, follower_count: 3 },
      ),
    ).toEqual({ following: false, followerCount: 3 })
  })

  it('restores the previous state on failure', () => {
    const previous = { following: false, followerCount: 4 }

    expect(rollback(previous)).toBe(previous)
  })

  it('maps 429 to rate-limited with Retry-After or 3000 ms', () => {
    expect(followFailure(new ApiError('slow', 429, 7000))).toBe('rate-limited')
    expect(followWaitMs(new ApiError('slow', 429, 7000))).toBe(7000)
    expect(followWaitMs(new ApiError('slow', 429))).toBe(FOLLOW_RETRY_AFTER_DEFAULT_MS)
    expect(followWaitMs(new ApiError('slow', 429, 3_600_000))).toBe(60_000)
    expect(FOLLOW_RETRY_AFTER_DEFAULT_MS).toBe(3000)
    expect(followFailureMessage('rate-limited', { waitMs: 7000 })).toBe(
      'Too many follow changes. Try again in 7 seconds.',
    )
    expect(followFailureMessage('rate-limited', { waitMs: 1000 })).toBe(
      'Too many follow changes. Try again in 1 second.',
    )
  })

  it('maps 404 to gone and 401 to signed-out', () => {
    expect(followFailure(new ApiError('x', 404))).toBe('gone')
    expect(followFailure(new ApiError('x', 401))).toBe('signed-out')
    expect(followFailure(new ApiError('x', 403))).toBe('forbidden')
    expect(followFailureMessage('forbidden')).toBe("You can't follow this writer.")
    expect(followFailure(new ApiError('x', 0))).toBe('error')
    expect(followFailure(new Error('network'))).toBe('error')
    expect(followFailureMessage('gone')).toBe('This writer is no longer on Horizon.')
    expect(followFailureMessage('error')).toBe("Couldn't update. Try again.")
  })

  it('never offers following yourself or an unknown author', () => {
    expect(canFollow({ viewerId: 1, authorId: 2 })).toBe(true)
    expect(canFollow({ viewerId: null, authorId: 2 })).toBe(true)
    expect(canFollow({ viewerId: 2, authorId: 2 })).toBe(false)
    expect(canFollow({ viewerId: 1, authorId: undefined })).toBe(false)
    expect(canFollow({ viewerId: 1, authorId: 0 })).toBe(false)
    expect(canFollow({ viewerId: 1, authorId: 2_147_483_648 })).toBe(false)
  })

  it('keeps search and hash in the sign-in return path', () => {
    expect(
      guestFollowLocation({ pathname: '/blog/abc', search: '?x=1', hash: '#comments' }),
    ).toEqual({ pathname: '/login', state: { from: '/blog/abc?x=1#comments' } })
    expect(guestFollowLocation({ pathname: '/blog/abc' }).state.from).toBe('/blog/abc')
    expect(guestFollowLocation({ pathname: '//evil.example' }).state.from).toBe('/')
  })

  it('writes counts with grouping and a singular', () => {
    expect(followerLabel(1)).toBe('1 follower')
    expect(followerLabel(1204)).toBe('1,204 followers')
    expect(followerLabel(0)).toBe('0 followers')
  })
})

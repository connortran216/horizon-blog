import { describe, expect, it } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import {
  MAX_BACKOFF_MS,
  POLL_INTERVAL_MS,
  afterMarkOne,
  badgeText,
  bellLabel,
  classifyFailure,
  delayOnVisible,
  menuButtonLabel,
  nextDelay,
  riseAnnouncement,
} from './notificationCount.logic'

describe('polling delays', () => {
  it('polls again after 60 s', () => {
    expect(nextDelay({ outcome: 'ok', failures: 0 })).toBe(POLL_INTERVAL_MS)
    expect(POLL_INTERVAL_MS).toBe(60_000)
  })

  it('waits Retry-After when it is longer than a minute', () => {
    expect(nextDelay({ outcome: 'rate-limited', retryAfterMs: 90_000, failures: 0 })).toBe(90_000)
    expect(nextDelay({ outcome: 'rate-limited', retryAfterMs: 5000, failures: 0 })).toBe(60_000)
    expect(nextDelay({ outcome: 'rate-limited', failures: 0 })).toBe(60_000)
  })

  it('doubles the wait after each failure up to 10 minutes', () => {
    const waits = [1, 2, 3, 4, 5, 6, 7].map((failures) => nextDelay({ outcome: 'error', failures }))

    expect(waits.slice(0, 4)).toEqual([60_000, 120_000, 240_000, 480_000])
    expect(waits.slice(4)).toEqual([MAX_BACKOFF_MS, MAX_BACKOFF_MS, MAX_BACKOFF_MS])
  })

  it('polls at once on return only after a minute has passed', () => {
    expect(delayOnVisible(undefined, 1000)).toBe(0)
    expect(delayOnVisible(0, 90_000)).toBe(0)
    expect(delayOnVisible(0, 20_000)).toBe(40_000)
    expect(delayOnVisible(0, 20_000, 120_000)).toBe(100_000)
  })

  it('tells a 429, a 401 and anything else apart', () => {
    expect(classifyFailure(new ApiError('slow', 429, 30_000))).toEqual({
      outcome: 'rate-limited',
      retryAfterMs: 30_000,
    })
    expect(classifyFailure(new ApiError('no', 401))).toEqual({ outcome: 'signed-out' })
    expect(classifyFailure(new ApiError('boom', 500))).toEqual({ outcome: 'error' })
    expect(classifyFailure(new TypeError('offline'))).toEqual({ outcome: 'error' })
  })
})

describe('badge and names', () => {
  it('shows no badge for 0, the number to 99 and 99+ for 100', () => {
    expect(badgeText(0)).toBe('')
    expect(badgeText(1)).toBe('1')
    expect(badgeText(99)).toBe('99')
    expect(badgeText(100)).toBe('99+')
  })

  it('names the bell with the count', () => {
    expect(bellLabel(0)).toBe('Notifications')
    expect(bellLabel(3)).toBe('Notifications, 3 unread')
    expect(bellLabel(100)).toBe('Notifications, more than 99 unread')
  })

  it('names the menu button with the count', () => {
    expect(menuButtonLabel(false, 0)).toBe('Open menu')
    expect(menuButtonLabel(false, 3)).toBe('Open menu, 3 unread notifications')
    expect(menuButtonLabel(false, 1)).toBe('Open menu, 1 unread notification')
    expect(menuButtonLabel(true, 100)).toBe('Close menu, more than 99 unread notifications')
  })

  it('does not decrement from 100 and never goes below 0', () => {
    expect(afterMarkOne(100, 1)).toBe(100)
    expect(afterMarkOne(5, 1)).toBe(4)
    expect(afterMarkOne(1, 3)).toBe(0)
    expect(afterMarkOne(0, 1)).toBe(0)
    expect(afterMarkOne(5, 0)).toBe(5)
  })

  it('announces only a rise', () => {
    expect(riseAnnouncement(undefined, 3)).toBe('')
    expect(riseAnnouncement(3, 3)).toBe('')
    expect(riseAnnouncement(5, 2)).toBe('')
    expect(riseAnnouncement(2, 3)).toBe('You have 3 unread notifications.')
    expect(riseAnnouncement(0, 1)).toBe('You have 1 unread notification.')
    expect(riseAnnouncement(98, 100)).toBe('You have more than 99 unread notifications.')
  })
})

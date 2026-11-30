import { ApiError } from '../../core/services/api.service'

/** One poll a minute while the tab is visible and the reader is signed in. */
export const POLL_INTERVAL_MS = 60_000
/** Failures back off 60 s, 120 s, 240 s ... up to this. */
export const MAX_BACKOFF_MS = 600_000
/** The server's "100" means "100 or more". */
export const COUNT_CAP = 100

export type PollOutcome = 'ok' | 'rate-limited' | 'error'

export interface NextDelayInput {
  outcome: PollOutcome
  /** The `Retry-After` of a 429, when it sent a usable one. */
  retryAfterMs?: number
  /** Failures in a row, this one included. */
  failures: number
}

/** The wait before the next request, measured from the last answer. */
export const nextDelay = ({ outcome, retryAfterMs, failures }: NextDelayInput): number => {
  if (outcome === 'ok') return POLL_INTERVAL_MS
  if (outcome === 'rate-limited') return Math.max(POLL_INTERVAL_MS, retryAfterMs ?? 0)
  const doublings = Math.max(0, failures - 1)

  return Math.min(MAX_BACKOFF_MS, POLL_INTERVAL_MS * 2 ** Math.min(doublings, 10))
}

/**
 * When the tab becomes visible again: now if a full wait has passed since the last answer, else
 * the remainder, so flipping visibility never sends a request per flip.
 */
export const delayOnVisible = (
  lastAnswerAt: number | undefined,
  now: number,
  waitMs: number = POLL_INTERVAL_MS,
): number => (lastAnswerAt === undefined ? 0 : Math.max(0, lastAnswerAt + waitMs - now))

export const classifyFailure = (
  error: unknown,
): { outcome: 'rate-limited' | 'error' | 'signed-out'; retryAfterMs?: number } => {
  if (error instanceof ApiError) {
    if (error.status === 429) return { outcome: 'rate-limited', retryAfterMs: error.retryAfterMs }
    if (error.status === 401) return { outcome: 'signed-out' }
  }

  return { outcome: 'error' }
}

/** `''` for 0, the number to 99, `99+` for 100. */
export const badgeText = (count: number): string => {
  if (count <= 0) return ''

  return count >= COUNT_CAP ? '99+' : String(count)
}

export const bellLabel = (count: number): string => {
  if (count <= 0) return 'Notifications'

  return count >= COUNT_CAP
    ? 'Notifications, more than 99 unread'
    : `Notifications, ${count} unread`
}

export const menuButtonLabel = (isOpen: boolean, count: number): string => {
  const base = isOpen ? 'Close menu' : 'Open menu'
  if (count <= 0) return base

  return count >= COUNT_CAP
    ? `${base}, more than 99 unread notifications`
    : `${base}, ${count} unread notification${count === 1 ? '' : 's'}`
}

/**
 * An item opened: one less per unread group it stood for, never below 0, and never from "100 or
 * more" (the real number is unknown until the next poll).
 */
export const afterMarkOne = (count: number, unreadGroups: number): number => {
  if (unreadGroups <= 0 || count >= COUNT_CAP) return count

  return Math.max(0, count - unreadGroups)
}

/** Spoken only when the count rises; `''` otherwise. */
export const riseAnnouncement = (previous: number | undefined, next: number): string => {
  if (previous === undefined || next <= previous) return ''

  return next >= COUNT_CAP
    ? 'You have more than 99 unread notifications.'
    : `You have ${next} unread notification${next === 1 ? '' : 's'}.`
}

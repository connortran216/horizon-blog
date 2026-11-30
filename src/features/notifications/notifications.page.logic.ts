import { ApiError } from '../../core/services/api.service'

export const NOTIFICATIONS_PAGE_SIZE = 20
/** A 429 without `Retry-After` keeps "Try again" off for this long. */
export const NOTIFICATIONS_RETRY_DEFAULT_MS = 3000
export const NOTIFICATIONS_RETRY_MAX_MS = 60_000

export type NotificationsFailure = { kind: 'error' } | { kind: 'rate-limited'; waitMs: number }

export const notificationsFailure = (error: unknown): NotificationsFailure => {
  if (error instanceof ApiError && error.status === 429) {
    return {
      kind: 'rate-limited',
      waitMs: Math.min(
        error.retryAfterMs ?? NOTIFICATIONS_RETRY_DEFAULT_MS,
        NOTIFICATIONS_RETRY_MAX_MS,
      ),
    }
  }

  return { kind: 'error' }
}

export const failureText = (failure: NotificationsFailure): string => {
  if (failure.kind === 'rate-limited') {
    const seconds = Math.max(1, Math.ceil(failure.waitMs / 1000))

    return `Too many requests. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
  }

  return "Notifications couldn't load."
}

export const MARK_ALL_FAILED_TEXT = "We couldn't mark these as read. Try again."

export const markedText = (count: number): string => `Marked ${count} as read`

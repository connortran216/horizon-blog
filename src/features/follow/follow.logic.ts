/**
 * The rules of following that need no DOM: the optimistic flip, what the server's answer replaces,
 * which failures mean what, who may be offered a Follow button, and where a guest is sent.
 */

import { ApiError } from '../../core/services/api.service'
import { normalizeRedirectTo } from '../auth/utils/googleSso'
import { isFollowableId } from './follow.api'
import type { ApiFollowState, FollowFailureKind, FollowState } from './follow.types'

/** One token refills every 3 s on the backend, so a 429 without `Retry-After` waits that long. */
export const FOLLOW_RETRY_AFTER_DEFAULT_MS = 3000
/** A `Retry-After` longer than this is not waited out: the button comes back after a minute. */
export const FOLLOW_RETRY_AFTER_MAX_MS = 60_000
/** A known follow state is refetched by the next subscriber once it is this old (one page view). */
export const FOLLOW_STATE_TTL_MS = 30_000

/** The state a click shows at once, before the server has answered. */
export const optimisticToggle = (state: FollowState): FollowState => {
  const following = !state.following
  if (state.followerCount === undefined) return { following }

  return { following, followerCount: Math.max(0, state.followerCount + (following ? 1 : -1)) }
}

/** The server's answer is authoritative for both values. */
export const settle = (_state: FollowState, response: ApiFollowState): FollowState => ({
  following: response.following,
  followerCount: response.follower_count,
})

/** A failed request puts back exactly what the reader saw before the click. */
export const rollback = (previous: FollowState): FollowState => previous

export const followFailure = (error: unknown): FollowFailureKind => {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'rate-limited'
    if (error.status === 404) return 'gone'
    if (error.status === 403) return 'forbidden'
    if (error.status === 401) return 'signed-out'
  }

  return 'error'
}

/** The wait a 429 asks for, from its `Retry-After` header, or the default. */
export const followWaitMs = (error: unknown): number =>
  error instanceof ApiError && error.retryAfterMs !== undefined
    ? Math.min(error.retryAfterMs, FOLLOW_RETRY_AFTER_MAX_MS)
    : FOLLOW_RETRY_AFTER_DEFAULT_MS

/** No button for yourself or for an author whose id is unknown or out of range. */
export const canFollow = ({
  viewerId,
  authorId,
}: {
  viewerId?: number | null
  authorId?: number | null
}): boolean => isFollowableId(authorId) && viewerId !== authorId

export interface FollowReturnLocation {
  pathname: string
  search?: string
  hash?: string
}

/** The sign-in link for a guest: it returns to exactly this page, query and fragment included. */
export const guestFollowLocation = (location: FollowReturnLocation) => ({
  pathname: '/login',
  state: {
    from: normalizeRedirectTo(`${location.pathname}${location.search ?? ''}${location.hash ?? ''}`),
  },
})

export const followerLabel = (count: number): string =>
  `${count.toLocaleString('en-US')} ${count === 1 ? 'follower' : 'followers'}`

/** The text of a failure, for the status region beside the button. */
export const followFailureMessage = (
  kind: FollowFailureKind,
  { waitMs }: { waitMs?: number } = {},
): string => {
  switch (kind) {
    case 'rate-limited': {
      const seconds = Math.max(1, Math.ceil((waitMs ?? FOLLOW_RETRY_AFTER_DEFAULT_MS) / 1000))
      return `Too many follow changes. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
    }
    case 'gone':
      return 'This writer is no longer on Horizon.'
    case 'forbidden':
      return "You can't follow this writer."
    case 'signed-out':
    case 'error':
      return "Couldn't update. Try again."
  }
}

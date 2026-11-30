import { ApiError } from '../../core/services/api.service'
import type { Comment } from './comments.types'

/**
 * Whose comment is being removed. The backend sets `can_edit` only for a comment's own author, and
 * comments carry no author id, so a removable comment the viewer cannot edit is someone else's:
 * the post author moderating.
 */
export type RemovalKind = 'own' | 'moderation'

export const removalKind = (comment: Pick<Comment, 'canRemove' | 'canEdit'>): RemovalKind =>
  comment.canRemove && !comment.canEdit ? 'moderation' : 'own'

export interface RemovalCopy {
  header: string
  body: string
  confirmLabel: string
  /** The row button's accessible name; its visible text stays "Remove". */
  buttonName: string
}

export const removalCopy = (kind: RemovalKind, authorName?: string | null): RemovalCopy => {
  if (kind === 'own') {
    return {
      header: 'Remove this comment?',
      body: 'Its text will no longer be visible. Replies remain in context when needed.',
      confirmLabel: 'Remove',
      buttonName: 'Remove',
    }
  }

  const name = authorName?.trim()
  const subject = name ? `${name}'s comment` : 'This comment'

  return {
    header: "Remove this reader's comment?",
    body: `You can remove comments on this post. ${subject} will be hidden for everyone, and replies stay in place. This can't be undone.`,
    confirmLabel: 'Remove comment',
    buttonName: name ? `Remove ${name}'s comment` : 'Remove this comment',
  }
}

export type RemovalErrorKind = 'already-removed' | 'gone' | 'forbidden' | 'rate-limited' | 'failed'

export interface RemovalErrorState {
  kind: RemovalErrorKind
  message: string
  /** When the server says a retry may succeed (429 only). */
  retryAt?: number
  /** 404 only: the first page was reloaded successfully afterwards. */
  reloaded?: boolean
}

export const REMOVAL_MESSAGES = {
  'already-removed': 'This comment had already been removed.',
  gone: 'This comment is no longer here.',
  forbidden: "You can't remove this comment.",
  failed: "That comment couldn't be removed. Try again.",
} as const

export const COMMENTS_UPDATED_TEXT = 'Comments updated.'

export const removalErrorState = (error: unknown, now: number = Date.now()): RemovalErrorState => {
  const status = error instanceof ApiError ? error.status : 0

  if (status === 409)
    return { kind: 'already-removed', message: REMOVAL_MESSAGES['already-removed'] }
  if (status === 404) return { kind: 'gone', message: REMOVAL_MESSAGES.gone }
  if (status === 403) return { kind: 'forbidden', message: REMOVAL_MESSAGES.forbidden }
  if (status === 429) {
    const waitMs = error instanceof ApiError ? (error.retryAfterMs ?? 3000) : 3000
    const seconds = Math.max(1, Math.ceil(waitMs / 1000))

    return {
      kind: 'rate-limited',
      message: `Too many changes at once. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`,
      retryAt: now + waitMs,
    }
  }

  return { kind: 'failed', message: REMOVAL_MESSAGES.failed }
}

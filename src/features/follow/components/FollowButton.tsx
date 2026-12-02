import { useId } from 'react'
import { Box, VisuallyHidden } from '@chakra-ui/react'
import { useLocation } from 'react-router-dom'

import { ActionLink, Button, PressFeedback, Text, useMotionPolicy } from '../../../design-system'
import { space } from '../../../theme/tokens'
import { canFollow, followFailureMessage, guestFollowLocation } from '../follow.logic'
import { useFollowState, type FollowNotice } from '../followStore'

export interface FollowButtonProps {
  authorId?: number
  authorName: string
  size?: 'sm' | 'md'
  /** `inline` is the text form that sits beside an author's name in a byline. */
  variant?: 'button' | 'inline'
  /** The author's follower count from the public profile, used until the store has an answer. */
  initialCount?: number
}

const noticeText = (notice: FollowNotice, name: string): string => {
  switch (notice.kind) {
    case 'followed':
      return `You follow ${name}.`
    case 'unfollowed':
      return `You unfollowed ${name}.`
    default:
      return followFailureMessage(notice.kind, {
        waitMs: 'waitMs' in notice ? notice.waitMs : undefined,
      })
  }
}

/**
 * Follow or unfollow one author. Signed-in readers get a toggle button whose name stays
 * "Follow {name}" while `aria-pressed` carries the state; guests get a link to sign-in that
 * returns to this exact page. Nothing renders for the author's own id or an unknown author.
 */
export function FollowButton({
  authorId,
  authorName,
  size = 'sm',
  variant = 'button',
  initialCount,
}: FollowButtonProps) {
  const { entry, viewerId, authLoading, toggle } = useFollowState(authorId, { initialCount })
  const location = useLocation()
  const source = useId()
  const policy = useMotionPolicy()

  if (authLoading || !canFollow({ viewerId, authorId })) return null

  if (viewerId === null) {
    const target = guestFollowLocation(location)

    return (
      <ActionLink
        to={target.pathname}
        state={target.state}
        {...(variant === 'inline'
          ? { textStyle: 'meta', fontWeight: 'semibold', underline: 'hover' as const }
          : { weight: 'secondary' as const })}
        aria-label={`Sign in to follow ${authorName}`}
      >
        Follow
      </ActionLink>
    )
  }

  const following = entry.state?.following ?? false
  const notice = entry.notice?.source === source ? entry.notice.value : undefined
  const failed = notice !== undefined && notice.kind !== 'followed' && notice.kind !== 'unfollowed'
  /*
   * Waiting (the first GET, a 429) is aria-disabled with an ignored click rather than natively
   * disabled, so a keyboard reader who just pressed it keeps focus on it. Only a writer who cannot
   * be followed at all is natively disabled.
   */
  const waiting = entry.loading || entry.blocked
  const button = (
    <Button
      tone={variant === 'inline' ? 'link' : following ? 'quiet' : 'secondary'}
      size={size}
      aria-label={`Follow ${authorName}`}
      aria-pressed={following}
      aria-busy={entry.busy || entry.loading}
      aria-disabled={waiting ? true : undefined}
      isDisabled={entry.gone}
      onClick={() => {
        if (!waiting) toggle(source)
      }}
    >
      {following ? 'Following' : 'Follow'}
    </Button>
  )

  return (
    <Box display="inline-flex" flexWrap="wrap" alignItems="center" gap={space[2]}>
      {policy.reduced ? button : <PressFeedback>{button}</PressFeedback>}
      <Box role="status" aria-live="polite">
        {notice === undefined ? null : failed ? (
          <Text recipe="metadata" color="status.danger">
            {noticeText(notice, authorName)}
          </Text>
        ) : (
          <VisuallyHidden>{noticeText(notice, authorName)}</VisuallyHidden>
        )}
      </Box>
    </Box>
  )
}

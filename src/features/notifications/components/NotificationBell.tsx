import { Box, VisuallyHidden, type ButtonProps } from '@chakra-ui/react'
import { FiBell } from 'react-icons/fi'
import { Link as RouterLink } from 'react-router-dom'

import { IconButton } from '../../../design-system'
import { componentTokens } from '../../../theme/tokens'
import { useNotificationCount } from '../NotificationCountContext'
import { badgeText, bellLabel } from '../notificationCount.logic'

export interface NotificationBellViewProps {
  count: number
  /** Spoken (politely) only when a poll raised the count. */
  announcement?: string
  display?: ButtonProps['display']
}

/**
 * The bell as a link to `/notifications`. Its name carries the count, so the badge text is hidden
 * from assistive technology; the polite region is mounted with the bell and stays empty until the
 * count rises.
 */
export function NotificationBellView({
  count,
  announcement = '',
  display,
}: NotificationBellViewProps) {
  const badge = badgeText(count)

  return (
    <>
      <IconButton
        as={RouterLink}
        {...{ to: '/notifications' }}
        // The button recipe on a real anchor: no `type`, which belongs to a button.
        type={undefined}
        label={bellLabel(count)}
        tone="quiet"
        display={display}
        icon={
          <Box as="span" position="relative" display="inline-flex">
            <FiBell />
            {badge ? (
              <Box
                as="span"
                position="absolute"
                top="-8px"
                insetInlineStart="8px"
                minW="18px"
                h="18px"
                px="4px"
                borderRadius="full"
                bg={componentTokens.control.solidBg}
                color={componentTokens.control.solidFg}
                fontSize="11px"
                lineHeight="18px"
                fontWeight="bold"
                textAlign="center"
                data-notification-badge
              >
                {badge}
              </Box>
            ) : null}
          </Box>
        }
      />
      <VisuallyHidden role="status" aria-live="polite">
        {announcement}
      </VisuallyHidden>
    </>
  )
}

/** The signed-in header's bell, wired to the count. */
export function NotificationBell({ display }: { display?: ButtonProps['display'] }) {
  const { count, announcement } = useNotificationCount()

  return <NotificationBellView count={count} announcement={announcement} display={display} />
}

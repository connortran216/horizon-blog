import { Box } from '@chakra-ui/react'

import { StateHandoff } from '../../../design-system'
import type { NotificationItem as Item } from '../notifications.types'
import { NotificationItem } from './NotificationItem'

export interface NotificationListProps {
  items: readonly Item[]
  onOpen: (item: Item) => void
  focusId?: number
  now?: number
}

/**
 * The list. The read/unread hand-off trace plays once when the last unread item is read (Mark all
 * as read); each item reveals as it scrolls in (in `NotificationItem`). Both follow the motion policy.
 */
export function NotificationList({ items, onOpen, focusId, now }: NotificationListProps) {
  const anyUnread = items.some((item) => !item.read)

  return (
    <StateHandoff stateKey={anyUnread ? 'unread' : 'all-read'}>
      <Box as="ul" m={0} p={0} aria-label="Notifications">
        {items.map((item) => (
          <NotificationItem
            key={item.id}
            item={item}
            onOpen={onOpen}
            focused={focusId !== undefined && item.id === focusId}
            now={now}
          />
        ))}
      </Box>
    </StateHandoff>
  )
}

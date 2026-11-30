import { useEffect, useRef } from 'react'
import { Box, Flex, VisuallyHidden } from '@chakra-ui/react'

import { ActionLink, Avatar, Reveal, Text } from '../../../design-system'
import { space } from '../../../theme/tokens'
import { notificationSentence, relativeTime } from '../notifications.format'
import type { NotificationItem as Item } from '../notifications.types'

const MAX_AVATARS = 3

/** Where the item leads, or `null` when there is nothing to open. */
export const notificationTarget = (item: Item): string | null => {
  if (item.type === 'new_follower') return item.actors[0]?.href ?? null
  if (item.post === null) return null

  return `${item.post.href}${item.commentAnchor ?? ''}`
}

export interface NotificationItemProps {
  item: Item
  /** Called when an unread item's link is activated; the caller marks it read. */
  onOpen: (item: Item) => void
  /** Move focus to this item (the first one a "Show older" loaded). */
  focused?: boolean
  now?: number
}

/**
 * One notification: up to three avatars, one sentence that is the only link, the time, and an
 * unread marker that is text as well as a dot. No control sits inside the link.
 */
export function NotificationItem({ item, onOpen, focused = false, now }: NotificationItemProps) {
  const rowRef = useRef<HTMLLIElement>(null)
  const sentence = notificationSentence(item)
  const target = notificationTarget(item)

  useEffect(() => {
    if (focused) rowRef.current?.focus()
  }, [focused])

  const words = (
    <>
      {item.read ? null : <VisuallyHidden>Unread, </VisuallyHidden>}
      <Text as="span" recipe="body" fontWeight={item.read ? 'normal' : 'semibold'}>
        {sentence.actors} {sentence.verb}
        {sentence.target ? ' ' : ''}
      </Text>
      {sentence.target ? (
        <Text
          as="span"
          recipe="body"
          fontWeight={item.read ? 'normal' : 'semibold'}
          fontStyle={sentence.unavailable ? 'italic' : undefined}
        >
          {sentence.target}
        </Text>
      ) : null}
    </>
  )

  return (
    <Box
      as="li"
      ref={rowRef}
      tabIndex={-1}
      data-read={item.read ? 'true' : 'false'}
      listStyleType="none"
    >
      <Reveal trigger="inView">
        <Flex align="flex-start" gap={space[3]} py={space[3]}>
          <Flex flexShrink={0} aria-hidden="true">
            {item.actors.slice(0, MAX_AVATARS).map((actor, index) => (
              <Box key={actor.id} ml={index === 0 ? 0 : `calc(-1 * ${space[2]})`}>
                <Avatar size="sm" name={actor.name} src={actor.avatarUrl} />
              </Box>
            ))}
          </Flex>
          <Box minW={0} flex="1">
            {target ? (
              <ActionLink
                to={target}
                underline="hover"
                onClick={() => onOpen(item)}
                onAuxClick={(event) => {
                  // A middle-click opens a new tab and counts as opening it.
                  if (event.button === 1) onOpen(item)
                }}
                display="inline"
              >
                {words}
              </ActionLink>
            ) : (
              <Box>{words}</Box>
            )}
            <Box as="time" display="block" dateTime={item.createdAt}>
              <Text as="span" recipe="metadata">
                {relativeTime(item.createdAt, now)}
              </Text>
            </Box>
          </Box>
          {item.read ? null : (
            <>
              <Box
                aria-hidden="true"
                flexShrink={0}
                mt={space[2]}
                w={space[2]}
                h={space[2]}
                borderRadius="full"
                bg="action.primary"
              />
            </>
          )}
        </Flex>
      </Reveal>
    </Box>
  )
}

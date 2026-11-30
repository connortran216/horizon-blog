import { Box, Flex } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'

import {
  Button,
  DestructiveAction,
  FeedbackSurface,
  ErrorState,
  Heading,
  LayoutTransition,
  PanelLoading,
  Reveal,
  RetryAction,
  Stack,
  Surface,
  Text,
} from '../../../design-system'
import { connectionDates, disconnectCopy, scopeText, sessionsText } from '../mcpConnections.logic'
import type { McpConnection } from '../mcpConnections.types'

export interface ConnectedAppsListProps {
  items: readonly McpConnection[]
  loading?: boolean
  /** The sentence for a failed list request; the setup section stays either way. */
  listError?: string | null
  onRetry?: () => void
  confirmingId: string | null
  submitting: boolean
  confirmError: string | null
  onStart: (clientId: string) => void
  onCancel: () => void
  onConfirm: () => void
  now?: number
}

/**
 * The connected apps. Every app-chosen string is a React text child. A confirmation opens inline
 * under its row and takes focus; closing it returns focus to that row's button, or to the heading
 * when the row is gone.
 */
export function ConnectedAppsList({
  items,
  loading = false,
  listError = null,
  onRetry = () => undefined,
  confirmingId,
  submitting,
  confirmError,
  onStart,
  onCancel,
  onConfirm,
  now,
}: ConnectedAppsListProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const confirmRef = useRef<HTMLDivElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const lastConfirming = useRef<string | null>(null)

  useEffect(() => {
    if (confirmingId !== null) {
      confirmRef.current?.focus()
    } else if (lastConfirming.current !== null) {
      const button = buttons.current.get(lastConfirming.current)
      if (button && button.isConnected) button.focus()
      else headingRef.current?.focus()
    }
    lastConfirming.current = confirmingId
  }, [confirmingId])

  return (
    <Stack gap={4}>
      <Heading as="h2" recipe="sectionTitle" ref={headingRef} tabIndex={-1}>
        Connected apps
      </Heading>
      {loading ? (
        <PanelLoading task="your connected apps" />
      ) : listError ? (
        <ErrorState failedAction="load your connected apps" detail={listError}>
          <RetryAction
            failedAction="load your connected apps"
            label="Try again"
            onRetry={onRetry}
          />
        </ErrorState>
      ) : items.length === 0 ? (
        <FeedbackSurface
          tone="empty"
          headline="No AI apps are connected yet."
          detail="Use the address above in your agent to connect one."
        />
      ) : (
        <Reveal trigger="mount">
          <Box as="ul" m={0} p={0} listStyleType="none" aria-label="Connected apps">
            {items.map((item) => {
              const dates = connectionDates(item, now)
              const sessions = sessionsText(item.activeSessions)
              const confirming = confirmingId === item.clientId

              return (
                <Box as="li" key={item.clientId} mb={3}>
                  <LayoutTransition>
                    <Surface>
                      <Stack gap={3}>
                        <Flex
                          direction={{ base: 'column', sm: 'row' }}
                          justify="space-between"
                          align={{ base: 'stretch', sm: 'flex-start' }}
                          gap={3}
                        >
                          <Stack gap={1} minW={0}>
                            <Text recipe="body" fontWeight="semibold" overflowWrap="anywhere">
                              <bdi>{item.name}</bdi>
                              {item.host ? (
                                <Text as="span" recipe="metadata" fontWeight="normal">
                                  {' via '}
                                  <bdi>{item.host}</bdi>
                                </Text>
                              ) : null}
                            </Text>
                            <Text recipe="metadata">{scopeText(item.scope)}</Text>
                            <Text recipe="metadata">
                              Connected <time dateTime={item.connectedAt}>{dates.connected}</time>
                            </Text>
                            {dates.lastUsed ? (
                              <Text recipe="metadata">
                                Last used <time dateTime={item.lastUsedAt}>{dates.lastUsed}</time>
                                {dates.lastUsedAbsolute ? ` (${dates.lastUsedAbsolute})` : ''}
                              </Text>
                            ) : null}
                            {sessions ? <Text recipe="metadata">{sessions}</Text> : null}
                          </Stack>
                          <div>
                            <Button
                              tone="secondary"
                              aria-label={`Disconnect ${item.name}`}
                              isDisabled={submitting}
                              onClick={() => onStart(item.clientId)}
                              ref={(node: HTMLButtonElement | null) => {
                                if (node) buttons.current.set(item.clientId, node)
                                else buttons.current.delete(item.clientId)
                              }}
                            >
                              Disconnect
                            </Button>
                          </div>
                        </Flex>
                        {confirming ? (
                          <div ref={confirmRef} tabIndex={-1}>
                            <DestructiveAction
                              {...disconnectCopy(item)}
                              isSubmitting={submitting}
                              error={confirmError ?? undefined}
                              onCancel={onCancel}
                              onConfirm={onConfirm}
                            />
                          </div>
                        ) : null}
                      </Stack>
                    </Surface>
                  </LayoutTransition>
                </Box>
              )
            })}
          </Box>
        </Reveal>
      )}
    </Stack>
  )
}

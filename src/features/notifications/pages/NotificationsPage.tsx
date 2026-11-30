import { VisuallyHidden } from '@chakra-ui/react'
import { useRef } from 'react'
import { FiCheck } from 'react-icons/fi'

import {
  ActionLink,
  Button,
  ContentContainer,
  EmptyState,
  ErrorState,
  Eyebrow,
  Heading,
  InlineLoading,
  PageLoading,
  RetryAction,
  Section,
  Stack,
  Text,
} from '../../../design-system'
import { NotificationList } from '../components/NotificationList'
import {
  MARK_ALL_FAILED_TEXT,
  failureText,
  type NotificationsFailure,
} from '../notifications.page.logic'
import type { NotificationItem } from '../notifications.types'
import { useNotificationsPage } from '../useNotificationsPage'

export interface NotificationsViewProps {
  items: readonly NotificationItem[]
  loading: boolean
  failure: NotificationsFailure | null
  /** A 429 wait is running: "Try again" stays off. */
  waiting: boolean
  onRetry: () => void
  hasMore: boolean
  loadingMore: boolean
  /** A 429 wait on Show older is running. */
  moreWaiting?: boolean
  moreFailure: NotificationsFailure | null
  onShowOlder: () => void
  focusId?: number
  onOpen: (item: NotificationItem) => void
  /** May resolve `true` when everything was marked; focus then moves to the heading. */
  onMarkAll: () => void | Promise<boolean | void>
  markingAll: boolean
  markAllFailed: boolean
  canMarkAll: boolean
  /** "Marked n as read": fills the status region that is always mounted. */
  announcement: string
  now?: number
}

/** The page without its data, so every state can be rendered as markup. */
export function NotificationsView({
  items,
  loading,
  failure,
  waiting,
  onRetry,
  hasMore,
  loadingMore,
  moreWaiting = false,
  moreFailure,
  onShowOlder,
  focusId,
  onOpen,
  onMarkAll,
  markingAll,
  markAllFailed,
  canMarkAll,
  announcement,
  now,
}: NotificationsViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  // The button turns off once everything is read, which would drop focus to the page.
  const handleMarkAll = async () => {
    const done = await onMarkAll()
    if (done === true) headingRef.current?.focus()
  }

  return (
    <ContentContainer>
      <Section density="compact">
        <Stack gap={6}>
          <Stack as="header" gap={3}>
            <Eyebrow as="p">Your account</Eyebrow>
            <Heading as="h1" recipe="pageTitle" ref={headingRef} tabIndex={-1}>
              Notifications
            </Heading>
            <Text recipe="body">
              Updates from writers you follow and replies to your writing. Older than 90 days are
              removed.
            </Text>
            <div>
              <Button
                tone="secondary"
                iconStart={<FiCheck aria-hidden="true" />}
                onClick={() => void handleMarkAll()}
                isDisabled={!canMarkAll || loading || failure !== null}
                isLoading={markingAll}
                loadingLabel="Marking notifications as read"
              >
                Mark all as read
              </Button>
            </div>
            {markAllFailed ? (
              <Text recipe="metadata" role="alert">
                {MARK_ALL_FAILED_TEXT}
              </Text>
            ) : null}
          </Stack>

          <VisuallyHidden role="status" aria-live="polite">
            {announcement}
          </VisuallyHidden>

          {loading ? (
            <PageLoading task="your notifications" />
          ) : failure ? (
            <ErrorState failedAction="load your notifications" detail={failureText(failure)}>
              <RetryAction
                failedAction="load your notifications"
                label="Try again"
                onRetry={onRetry}
                isDisabled={waiting}
              />
            </ErrorState>
          ) : items.length === 0 ? (
            <EmptyState
              subject="notifications"
              nextAction="When writers you follow publish, or someone replies to you, it shows up here."
            >
              <ActionLink to="/blog" weight="secondary">
                Browse blogs
              </ActionLink>
            </EmptyState>
          ) : (
            <Stack gap={4}>
              <NotificationList items={items} onOpen={onOpen} focusId={focusId} now={now} />
              {moreFailure ? (
                <Text recipe="metadata" role="alert">
                  {failureText(moreFailure)}
                </Text>
              ) : null}
              {loadingMore ? <InlineLoading task="older notifications" /> : null}
              {hasMore ? (
                <div>
                  <Button
                    tone="secondary"
                    onClick={onShowOlder}
                    isDisabled={loadingMore || moreWaiting}
                  >
                    {moreFailure ? 'Try again' : 'Show older'}
                  </Button>
                </div>
              ) : null}
            </Stack>
          )}
        </Stack>
      </Section>
    </ContentContainer>
  )
}

export default function NotificationsPage() {
  const page = useNotificationsPage()

  return (
    <NotificationsView
      items={page.items}
      loading={page.loading}
      failure={page.failure}
      waiting={page.waiting}
      onRetry={page.retry}
      hasMore={page.hasMore}
      loadingMore={page.loadingMore}
      moreWaiting={page.moreWaiting}
      moreFailure={page.moreFailure}
      onShowOlder={page.showOlder}
      focusId={page.focusId}
      onOpen={page.open}
      onMarkAll={page.markAll}
      markingAll={page.markingAll}
      markAllFailed={page.markAllFailed}
      canMarkAll={page.canMarkAll}
      announcement={page.announcement}
    />
  )
}

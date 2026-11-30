import { VisuallyHidden } from '@chakra-ui/react'
import { Navigate, useParams } from 'react-router-dom'

import { getRuntimeConfig } from '../../../config/runtime'
import { useAuth } from '../../../context/AuthContext'
import {
  ContentContainer,
  EmptyState,
  ErrorState,
  Eyebrow,
  Heading,
  PanelLoading,
  RetryAction,
  Section,
  Stack,
  Text,
} from '../../../design-system'
import { AgentSetupSection } from '../components/AgentSetupSection'
import { ConnectedAppsList } from '../components/ConnectedAppsList'
import type { McpConnection } from '../mcpConnections.types'
import { useMcpConnections } from '../useMcpConnections'

export interface McpConnectionsViewProps {
  mcpUrl: string
  items: readonly McpConnection[]
  loading: boolean
  listError: string | null
  onRetry: () => void
  confirmingId: string | null
  submitting: boolean
  confirmError: string | null
  statusMessage: string
  onStart: (clientId: string) => void
  onCancel: () => void
  onConfirm: () => void
  now?: number
}

/** The page without its data, so every state can be rendered as markup. */
export function McpConnectionsView({
  mcpUrl,
  items,
  loading,
  listError,
  onRetry,
  confirmingId,
  submitting,
  confirmError,
  statusMessage,
  onStart,
  onCancel,
  onConfirm,
  now,
}: McpConnectionsViewProps) {
  return (
    <ContentContainer>
      <Section density="compact">
        <Stack gap={8}>
          <Stack as="header" gap={3}>
            <Eyebrow as="p">Your account</Eyebrow>
            <Heading as="h1" recipe="pageTitle">
              AI agent connections
            </Heading>
            <Text recipe="body">
              Let an AI agent you already use draft and edit on Horizon. You approve each app, and
              you can disconnect it here.
            </Text>
          </Stack>

          <VisuallyHidden role="status" aria-live="polite">
            {statusMessage}
          </VisuallyHidden>

          <AgentSetupSection mcpUrl={mcpUrl} />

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
            <EmptyState
              subject="AI apps connected"
              nextAction="Use the address above in your agent to connect one."
            />
          ) : (
            <ConnectedAppsList
              items={items}
              confirmingId={confirmingId}
              submitting={submitting}
              confirmError={confirmError}
              onStart={onStart}
              onCancel={onCancel}
              onConfirm={onConfirm}
              now={now}
            />
          )}
        </Stack>
      </Section>
    </ContentContainer>
  )
}

/** The page always shows the signed-in user's connections; another username is redirected. */
export default function McpConnectionsPage() {
  const { username } = useParams()
  const { user } = useAuth()
  const page = useMcpConnections()

  if (user && username !== user.username) {
    return <Navigate replace to={`/profile/${encodeURIComponent(user.username)}/ai-agents`} />
  }

  return (
    <McpConnectionsView
      mcpUrl={getRuntimeConfig().mcpUrl}
      items={page.items}
      loading={page.loading}
      listError={page.listError}
      onRetry={page.retry}
      confirmingId={page.confirmingId}
      submitting={page.submitting}
      confirmError={page.confirmError}
      statusMessage={page.statusMessage}
      onStart={page.startDisconnect}
      onCancel={page.cancelDisconnect}
      onConfirm={() => void page.confirmDisconnect()}
    />
  )
}

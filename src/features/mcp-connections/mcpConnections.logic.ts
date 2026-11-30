import { ApiError } from '../../core/services/api.service'
import { relativeTime } from '../notifications/notifications.format'
import type { ApiMcpConnection, McpConnection } from './mcpConnections.types'

export const UNNAMED_APP = 'Unnamed app'

const WRITE_SCOPE = 'blog:write'

export const MCP_FORBIDDEN_WEBSITE_ONLY = 'Manage AI connections from the Horizon website'
export const WEBSITE_ONLY_TEXT = 'You can manage AI connections only from the Horizon website.'
export const FORBIDDEN_TEXT = "You don't have access to AI connections."
export const LIST_FAILED_TEXT = "Connected apps couldn't load."

/**
 * App-chosen text can carry bidi overrides or other invisible controls that reorder what the
 * owner reads (a name ending in U+202E flips the host beside it). Format (\p{Cf}) and control
 * characters are removed.
 */
export const cleanAppText = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\p{Cf}\p{Cc}]/gu, '').trim() : ''

/** Rows without a usable client id cannot be disconnected, so they are dropped. */
export const toMcpConnection = (api: ApiMcpConnection): McpConnection | null => {
  if (typeof api?.client_id !== 'string' || api.client_id === '') return null

  const name = cleanAppText(api.client_name)

  return {
    clientId: api.client_id,
    name: name === '' ? UNNAMED_APP : name,
    host: cleanAppText(api.redirect_host),
    scope: typeof api.scope === 'string' ? api.scope : '',
    connectedAt: api.connected_at,
    lastUsedAt: api.last_used_at,
    activeSessions: Number.isFinite(api.active_sessions) ? api.active_sessions : 0,
  }
}

export const toMcpConnections = (rows: readonly ApiMcpConnection[]): McpConnection[] =>
  rows.flatMap((row) => {
    const connection = toMcpConnection(row)

    return connection ? [connection] : []
  })

export const scopeText = (scope: string): string =>
  scope.trim() === WRITE_SCOPE ? 'Can write and publish on your account' : scope

/** Nothing for one session: only more than one is worth saying. */
export const sessionsText = (count: number): string | null =>
  count > 1 ? `${count} active sign-ins` : null

const absoluteDate = (iso: string): string => {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return ''

  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(time)
}

export interface ConnectionDates {
  connected: string
  lastUsed: string
  lastUsedAbsolute: string
}

export const connectionDates = (
  connection: McpConnection,
  now: number = Date.now(),
): ConnectionDates => ({
  connected: absoluteDate(connection.connectedAt),
  lastUsed: relativeTime(connection.lastUsedAt, now),
  lastUsedAbsolute: absoluteDate(connection.lastUsedAt),
})

export interface SetupSnippet {
  id: 'claude-code' | 'claude-ai' | 'cursor' | 'codex'
  title: string
  /** One sentence of instruction. */
  intro: string
  /** What the copy control puts on the clipboard; null when the step has no code. */
  code: string | null
  language?: string
  /** The path or place the code goes. */
  location?: string
}

export const setupSnippets = (url: string): SetupSnippet[] => [
  {
    id: 'claude-code',
    title: 'Claude Code',
    intro: 'Run this in your terminal.',
    code: `claude mcp add --transport http horizon-writer ${url}`,
    language: 'bash',
  },
  {
    id: 'claude-ai',
    title: 'Claude (claude.ai)',
    intro: 'Open Connectors in claude.ai, add a custom connector and paste the address.',
    code: null,
  },
  {
    id: 'cursor',
    title: 'Cursor',
    intro: 'Add this to ~/.cursor/mcp.json.',
    code: JSON.stringify({ mcpServers: { 'horizon-writer': { url } } }, null, 2),
    language: 'json',
    location: '~/.cursor/mcp.json',
  },
  {
    id: 'codex',
    title: 'Codex',
    intro: "Add the address as an HTTP MCP server in Codex's settings.",
    code: null,
  },
]

export interface DisconnectCopy {
  action: string
  subject: string
  consequence: string
  /** Connecting again restores it, so the dialog must not say "cannot be undone". */
  isReversible: boolean
}

export const disconnectCopy = (connection: McpConnection): DisconnectCopy => ({
  action: `Disconnect ${connection.name}`,
  subject: `${connection.name}${connection.host ? ` (via ${connection.host})` : ''}`,
  isReversible: true,
  consequence:
    'It stops working with your Horizon account right away, on every device where you approved it. Drafts and posts it already wrote stay. To use it again, connect it again and approve it.',
})

export type DisconnectOutcome = 'done' | 'already-gone' | 'failed'

export const disconnectOutcome = (error: unknown | null): DisconnectOutcome => {
  if (error === null) return 'done'
  if (error instanceof ApiError && error.status === 404) return 'already-gone'

  return 'failed'
}

const waitText = (error: ApiError): string => {
  const seconds = Math.max(1, Math.ceil((error.retryAfterMs ?? 3000) / 1000))

  return `Too many requests. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
}

/** The sentence for a failed request; `fallback` covers everything without its own wording. */
export const mcpErrorText = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError) {
    if (error.status === 429) return waitText(error)
    if (error.status === 403) {
      return error.message.trim() === MCP_FORBIDDEN_WEBSITE_ONLY
        ? WEBSITE_ONLY_TEXT
        : FORBIDDEN_TEXT
    }
  }

  return fallback
}

export const disconnectFailedText = (name: string): string =>
  `Couldn't disconnect ${name}. Try again.`
export const disconnectedStatus = (name: string): string => `Disconnected ${name}.`
export const alreadyDisconnectedStatus = (name: string): string =>
  `${name} was already disconnected.`

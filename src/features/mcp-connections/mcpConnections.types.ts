/** One connected AI app, exactly as `GET /users/me/mcp-connections` returns it. */
export interface ApiMcpConnection {
  client_id: string
  client_name: string
  redirect_host: string
  scope: string
  connected_at: string
  last_used_at: string
  active_sessions: number
}

export interface ApiMcpConnectionList {
  data?: ApiMcpConnection[] | null
}

export interface McpConnection {
  clientId: string
  /** Chosen by whoever registered the app: untrusted text, always rendered as text. */
  name: string
  /** Where the app redirects to; may be punycode. Shown beside every name. */
  host: string
  scope: string
  connectedAt: string
  lastUsedAt: string
  activeSessions: number
}

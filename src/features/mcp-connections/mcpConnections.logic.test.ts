import { describe, expect, it } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import {
  connectionDates,
  disconnectCopy,
  disconnectOutcome,
  mcpErrorText,
  scopeText,
  sessionsText,
  setupSnippets,
  toMcpConnection,
  toMcpConnections,
} from './mcpConnections.logic'
import type { ApiMcpConnection } from './mcpConnections.types'

const row = (patch: Partial<ApiMcpConnection> = {}): ApiMcpConnection => ({
  client_id: 'client-1',
  client_name: 'Claude',
  redirect_host: 'claude.ai',
  scope: 'blog:write',
  connected_at: '2026-11-20T12:00:00Z',
  last_used_at: '2026-11-30T11:00:00Z',
  active_sessions: 1,
  ...patch,
})

describe('mcpConnections logic', () => {
  it('maps a row and names an empty app Unnamed app', () => {
    expect(toMcpConnection(row())).toEqual({
      clientId: 'client-1',
      name: 'Claude',
      host: 'claude.ai',
      scope: 'blog:write',
      connectedAt: '2026-11-20T12:00:00Z',
      lastUsedAt: '2026-11-30T11:00:00Z',
      activeSessions: 1,
    })
    expect(toMcpConnection(row({ client_name: '   ' }))?.name).toBe('Unnamed app')
  })

  it('strips bidi and control characters from the name and host', () => {
    const item = toMcpConnection(
      row({ client_name: 'Claude\u202E', redirect_host: '\u2066claude.ai\u200F\u0007' }),
    )

    expect(item?.name).toBe('Claude')
    expect(item?.host).toBe('claude.ai')
    expect(toMcpConnection(row({ client_name: '\u202E\u200E' }))?.name).toBe('Unnamed app')
  })

  it('leaves the last-used text empty when the date is missing or unparseable', () => {
    const item = toMcpConnection(row({ last_used_at: 'not a date' }))!

    expect(connectionDates(item).lastUsed).toBe('')
    expect(connectionDates(item).lastUsedAbsolute).toBe('')
  })

  it('drops rows without a string client id', () => {
    const rows = [row(), row({ client_id: '' }), { ...row(), client_id: 7 as unknown as string }]

    expect(toMcpConnections(rows).map((item) => item.clientId)).toEqual(['client-1'])
  })

  it('describes blog:write in plain words and keeps an unknown scope raw', () => {
    expect(scopeText('blog:write')).toBe('Can write and publish on your account')
    expect(scopeText('files:read')).toBe('files:read')
  })

  it('omits the sign-in count for one session', () => {
    expect(sessionsText(1)).toBeNull()
    expect(sessionsText(3)).toBe('3 active sign-ins')
  })

  it('formats the dates', () => {
    const dates = connectionDates(toMcpConnection(row())!, Date.parse('2026-11-30T12:00:00Z'))

    expect(dates.connected).toContain('2026')
    expect(dates.lastUsed).toBe('1 hour ago')
    expect(dates.lastUsedAbsolute).toContain('Nov')
  })

  it('builds the four snippets with the address', () => {
    const url = 'https://mcp.example.test/mcp'
    const snippets = setupSnippets(url)

    expect(snippets.map((entry) => entry.title)).toEqual([
      'Claude Code',
      'Claude (claude.ai)',
      'Cursor',
      'Codex',
    ])
    expect(snippets[0].code).toBe(`claude mcp add --transport http horizon-writer ${url}`)
    expect(JSON.parse(snippets[2].code!)).toEqual({
      mcpServers: { 'horizon-writer': { url } },
    })
    // Codex and claude.ai are not verified against primary documentation: generic sentences only.
    expect(snippets[3].code).toBeNull()
    expect(snippets[3].intro).toBe("Add the address as an HTTP MCP server in Codex's settings.")
    expect(snippets[1].code).toBeNull()
    expect(snippets[1].intro).toContain('add a custom connector')
  })

  it('builds the confirmation copy from the name and host', () => {
    const copy = disconnectCopy(toMcpConnection(row())!)

    expect(copy.action).toBe('Disconnect Claude')
    expect(copy.subject).toBe('Claude (via claude.ai)')
    expect(copy.isReversible).toBe(true)
    expect(copy.consequence).toContain('stops working with your Horizon account right away')
  })

  it('treats 404 on disconnect as already gone', () => {
    expect(disconnectOutcome(null)).toBe('done')
    expect(disconnectOutcome(new ApiError('Connection not found', 404))).toBe('already-gone')
  })

  it('treats 500 and status 0 as failed', () => {
    expect(disconnectOutcome(new ApiError('boom', 500))).toBe('failed')
    expect(disconnectOutcome(new ApiError('offline', 0))).toBe('failed')
    expect(disconnectOutcome(new Error('x'))).toBe('failed')
  })

  it('words 403, 429 and other failures', () => {
    expect(
      mcpErrorText(new ApiError('Manage AI connections from the Horizon website', 403), 'x'),
    ).toBe('You can manage AI connections only from the Horizon website.')
    expect(mcpErrorText(new ApiError('Access denied', 403), 'x')).toBe(
      "You don't have access to AI connections.",
    )
    expect(mcpErrorText(new ApiError('slow', 429, 4000), 'x')).toBe(
      'Too many requests. Try again in 4 seconds.',
    )
    expect(mcpErrorText(new ApiError('boom', 500), 'fallback')).toBe('fallback')
  })
})

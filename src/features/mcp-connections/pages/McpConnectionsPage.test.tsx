// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { McpConnection } from '../mcpConnections.types'
import McpConnectionsPage, {
  McpConnectionsView,
  type McpConnectionsViewProps,
} from './McpConnectionsPage'

const auth = vi.hoisted(() => ({ status: 'authenticated', user: { id: 1, username: 'reader' } }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))
const hook = vi.hoisted(() => ({ calls: 0 }))
vi.mock('../useMcpConnections', () => ({
  useMcpConnections: () => ({
    ...(hook.calls++, {}),
    items: [],
    loading: true,
    listError: null,
    confirmingId: null,
    submitting: false,
    confirmError: null,
    statusMessage: '',
    retry: vi.fn(),
    startDisconnect: vi.fn(),
    cancelDisconnect: vi.fn(),
    confirmDisconnect: vi.fn(),
  }),
}))

const connection = (patch: Partial<McpConnection> = {}): McpConnection => ({
  clientId: 'c1',
  name: 'Claude',
  host: 'claude.ai',
  scope: 'blog:write',
  connectedAt: '2026-11-20T12:00:00Z',
  lastUsedAt: '2026-11-30T11:00:00Z',
  activeSessions: 3,
  ...patch,
})

const props = (patch: Partial<McpConnectionsViewProps> = {}): McpConnectionsViewProps => ({
  mcpUrl: 'https://mcp.example.test/mcp',
  items: [],
  loading: false,
  listError: null,
  onRetry: vi.fn(),
  confirmingId: null,
  submitting: false,
  confirmError: null,
  statusMessage: '',
  onStart: vi.fn(),
  onCancel: vi.fn(),
  onConfirm: vi.fn(),
  now: Date.parse('2026-11-30T12:00:00Z'),
  ...patch,
})

const render = (patch: Partial<McpConnectionsViewProps> = {}) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <MemoryRouter>
        <McpConnectionsView {...props(patch)} />
      </MemoryRouter>
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')

describe('McpConnectionsPage', () => {
  it('renders the setup section with the address', () => {
    const html = render()

    expect(html).toMatch(/<h1[^>]*>AI agent connections<\/h1>/)
    expect(html).toContain('Connect an agent')
    expect(html).toContain('Horizon Writer MCP address')
    expect(html).toContain(
      'claude mcp add --transport http horizon-writer https://mcp.example.test/mcp',
    )
    for (const title of ['Claude Code', 'Claude (claude.ai)', 'Cursor', 'Codex']) {
      expect(html).toContain(title)
    }
    expect(html).toContain('Add the address as an HTTP MCP server in Codex&#x27;s settings.')
    expect(html).not.toContain('mcp_servers')
    expect(html).toMatch(/<span role="status" aria-live="polite"[^>]*><\/span>/)
  })

  it('renders a row with name, via host, dates and scope text', () => {
    const html = render({ items: [connection()] })

    expect(html).toContain('Connected apps')
    expect(html).toContain('>Claude<')
    expect(html).toContain('via ')
    expect(html).toContain('claude.ai')
    expect(html).toContain('Can write and publish on your account')
    expect(html).toContain('Connected <time dateTime="2026-11-20T12:00:00Z"')
    expect(html).toContain('1 hour ago')
    expect(html).toContain('3 active sign-ins')
    expect(html).toContain('aria-label="Disconnect Claude"')
  })

  it('renders an app name containing markup as text', () => {
    const html = render({
      items: [connection({ name: '<img src=x onerror=alert(1)>', host: 'xn--e1afmkfd.test' })],
    })

    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('xn--e1afmkfd.test')
  })

  it('renders the empty state', () => {
    const html = render()

    expect(html).toContain('No AI apps are connected yet.')
    // The heading stays mounted above the empty state, so focus has a target.
    expect(html).toMatch(/<h2[^>]*>Connected apps<\/h2>/)
    expect(html).toContain('Use the address above in your agent to connect one.')
  })

  it('says the address is not configured yet, with no snippets or copy buttons', () => {
    const html = render({ mcpUrl: null })

    expect(html).toContain('address isn&#x27;t configured yet')
    expect(html).not.toContain('claude mcp add')
    expect(html).not.toContain('Copy the code')
    expect(html).not.toContain('Claude Code')
    expect(html).toContain('Connected apps')
  })

  it('wraps an app name in bdi', () => {
    expect(render({ items: [connection()] })).toContain('<bdi>Claude</bdi>')
  })

  it('hides the Last used line when the date is unusable', () => {
    expect(render({ items: [connection({ lastUsedAt: 'nope' })] })).not.toContain('Last used')
  })

  it('renders the loading state with setup still shown', () => {
    const html = render({ loading: true })

    expect(html).toContain('Loading your connected apps')
    expect(html).toContain('Connect an agent')
  })

  it('renders the list error with Try again while setup stays', () => {
    const html = render({ listError: "Connected apps couldn't load." })

    expect(html).toContain('We could not load your connected apps.')
    expect(html).toContain('Connected apps couldn&#x27;t load.')
    expect(html).toContain('Try to load your connected apps again')
    expect(html).toContain('Connect an agent')
  })

  it('fills the status region', () => {
    expect(render({ statusMessage: 'Disconnected Claude.' })).toContain('Disconnected Claude.')
  })

  it("redirects another username to the signed-in user's page", async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const Where = () => <output data-testid="where">{useLocation().pathname}</output>
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/profile/someone-else/ai-agents']}>
          <ChakraProvider theme={theme}>
            <Routes>
              <Route path="/profile/someone-else/ai-agents" element={<McpConnectionsPage />} />
              <Route path="/profile/reader/ai-agents" element={<p>own page</p>} />
            </Routes>
            <Where />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )

    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe(
      '/profile/reader/ai-agents',
    )
    expect(container.textContent).toContain('own page')
    // The redirect happens before the list hook ever runs: no list request is made.
    expect(hook.calls).toBe(0)
    act(() => root.unmount())
    container.remove()
  })
})

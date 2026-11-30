// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { McpConnection } from '../mcpConnections.types'
import { ConnectedAppsList, type ConnectedAppsListProps } from './ConnectedAppsList'

const connection = (id: string, patch: Partial<McpConnection> = {}): McpConnection => ({
  clientId: id,
  name: id,
  host: 'claude.ai',
  scope: 'blog:write',
  connectedAt: '2026-11-20T12:00:00Z',
  lastUsedAt: '2026-11-30T11:00:00Z',
  activeSessions: 1,
  ...patch,
})

describe('ConnectedAppsList', () => {
  let container: HTMLDivElement
  let root: Root
  const onStart = vi.fn()
  const onCancel = vi.fn()
  const onConfirm = vi.fn()

  const render = (patch: Partial<ConnectedAppsListProps> = {}) =>
    act(() =>
      root.render(
        <ChakraProvider theme={theme}>
          <ConnectedAppsList
            items={[connection('Claude'), connection('Cursor', { host: 'cursor.com' })]}
            confirmingId={null}
            submitting={false}
            confirmError={null}
            onStart={onStart}
            onCancel={onCancel}
            onConfirm={onConfirm}
            now={Date.parse('2026-11-30T12:00:00Z')}
            {...patch}
          />
        </ChakraProvider>,
      ),
    )

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    onStart.mockReset()
    onCancel.mockReset()
    onConfirm.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('names each Disconnect button with the app', () => {
    render()
    const labels = [...container.querySelectorAll('button')].map((b) =>
      b.getAttribute('aria-label'),
    )

    expect(labels).toEqual(['Disconnect Claude', 'Disconnect Cursor'])
  })

  it('starts a disconnect for the clicked row', () => {
    render()
    act(() => container.querySelectorAll('button')[1].click())

    expect(onStart).toHaveBeenCalledWith('Cursor')
  })

  it('opens the confirmation with the effect copy, focused, and wires its buttons', () => {
    render({ confirmingId: 'Claude' })
    const text = container.textContent ?? ''

    expect(text).toContain('Disconnect Claude?')
    expect(text).toContain('Claude (via claude.ai)')
    expect(text).not.toContain('This cannot be undone')
    expect(text).toContain('It stops working with your Horizon account right away')
    expect(container.querySelectorAll('section')).toHaveLength(1)
    expect(document.activeElement?.contains(container.querySelector('section'))).toBe(true)

    const keep = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Keep it')!
    const confirm = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Disconnect Claude',
    )!
    act(() => keep.click())
    act(() => confirm.click())
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('shows the error inside the confirmation and disables other rows while submitting', () => {
    render({ confirmingId: 'Claude', confirmError: "Couldn't disconnect Claude. Try again." })
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "Couldn't disconnect Claude. Try again.",
    )

    render({ confirmingId: 'Claude', submitting: true })
    const row = container.querySelector<HTMLButtonElement>('button[aria-label="Disconnect Cursor"]')
    expect(row?.disabled).toBe(true)
  })

  it('returns focus to the row button when the confirmation closes', () => {
    render({ confirmingId: 'Claude' })
    render({ confirmingId: null })

    expect(document.activeElement).toBe(
      container.querySelector('button[aria-label="Disconnect Claude"]'),
    )
  })

  it('returns focus to the heading when the row left', () => {
    render({ confirmingId: 'Claude' })
    render({ confirmingId: null, items: [connection('Cursor')] })

    expect(document.activeElement?.tagName).toBe('H2')
  })

  it('moves focus to the heading when the row leaves while the confirmation is still set', () => {
    render({ confirmingId: 'Claude' })
    // Real order: the refetch removes the row first, then the confirmation closes.
    render({ confirmingId: 'Claude', items: [connection('Cursor')] })
    render({ confirmingId: null, items: [connection('Cursor')] })

    expect(document.activeElement?.tagName).toBe('H2')
  })

  it('keeps the heading mounted above the empty state for the last app', () => {
    render({ confirmingId: 'Claude', items: [connection('Claude')] })
    render({ confirmingId: 'Claude', items: [] })
    render({ confirmingId: null, items: [] })

    expect(container.textContent).toContain('No AI apps are connected yet.')
    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement?.textContent).toBe('Connected apps')
  })
})

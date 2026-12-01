// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { AuthStatus } from '../../core/types/auth.types'
import type { ApiMcpConnection } from './mcpConnections.types'
import { useMcpConnections } from './useMcpConnections'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 1 },
  status: AuthStatus.AUTHENTICATED,
}
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))

const row = (id: string, name = id): ApiMcpConnection => ({
  client_id: id,
  client_name: name,
  redirect_host: 'claude.ai',
  scope: 'blog:write',
  connected_at: '2026-11-20T12:00:00Z',
  last_used_at: '2026-11-30T11:00:00Z',
  active_sessions: 1,
})

type Hook = ReturnType<typeof useMcpConnections>
let latest: Hook

describe('useMcpConnections', () => {
  let container: HTMLDivElement
  let root: Root
  const api = { list: vi.fn(), disconnect: vi.fn() }
  const Probe = () => {
    latest = useMcpConnections({ api })
    return null
  }
  const mount = () => act(async () => root.render(<Probe />))
  const confirm = async (id: string) => {
    act(() => latest.startDisconnect(id))
    await act(async () => latest.confirmDisconnect())
  }

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    auth.user = { id: 1 }
    auth.status = AuthStatus.AUTHENTICATED
    api.list.mockReset().mockResolvedValue([row('a', 'Claude'), row('b', 'Cursor')])
    api.disconnect.mockReset().mockResolvedValue(undefined)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it("loads the caller's connections once", async () => {
    await mount()

    expect(api.list).toHaveBeenCalledTimes(1)
    expect(latest.loading).toBe(false)
    expect(latest.items.map((item) => item.name)).toEqual(['Claude', 'Cursor'])
  })

  it('aborts on unmount', async () => {
    let signal: AbortSignal | undefined
    api.list.mockImplementation(({ signal: given }: { signal?: AbortSignal }) => {
      signal = given
      return new Promise(() => undefined)
    })
    await mount()
    expect(signal?.aborted).toBe(false)

    act(() => root.unmount())

    expect(signal?.aborted).toBe(true)
    root = createRoot(container)
  })

  it('refetches after a disconnect', async () => {
    await mount()
    api.list.mockResolvedValueOnce([row('b', 'Cursor')])
    await confirm('a')

    expect(api.disconnect).toHaveBeenCalledWith('a')
    expect(api.list).toHaveBeenCalledTimes(2)
    expect(latest.items.map((item) => item.clientId)).toEqual(['b'])
    expect(latest.confirmingId).toBeNull()
    expect(latest.submitting).toBe(false)
    expect(latest.statusMessage).toBe('Disconnected Claude.')
  })

  it('refetches and reports already disconnected on 404', async () => {
    await mount()
    api.disconnect.mockRejectedValueOnce(new ApiError('Connection not found', 404))
    api.list.mockResolvedValueOnce([row('b', 'Cursor')])
    await confirm('a')

    expect(api.list).toHaveBeenCalledTimes(2)
    expect(latest.statusMessage).toBe('Claude was already disconnected.')
    expect(latest.confirmError).toBeNull()
    expect(latest.confirmingId).toBeNull()
  })

  it('keeps the confirmation open with the error on failure', async () => {
    await mount()
    api.disconnect.mockRejectedValueOnce(new ApiError('boom', 500))
    await confirm('a')

    expect(latest.confirmingId).toBe('a')
    expect(latest.confirmError).toBe("Couldn't disconnect Claude. Try again.")
    expect(latest.submitting).toBe(false)
    expect(api.list).toHaveBeenCalledTimes(1)
  })

  it('allows one disconnect at a time', async () => {
    await mount()
    let release: () => void = () => undefined
    api.disconnect.mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)))
    act(() => latest.startDisconnect('a'))
    let first: Promise<void> | undefined
    act(() => {
      first = latest.confirmDisconnect()
    })
    expect(latest.submitting).toBe(true)

    act(() => latest.startDisconnect('b'))
    await act(async () => latest.confirmDisconnect())
    expect(latest.confirmingId).toBe('a')
    expect(api.disconnect).toHaveBeenCalledTimes(1)

    await act(async () => {
      release()
      await first
    })
    expect(latest.submitting).toBe(false)
  })

  it('shows the website-only message on 403 from an MCP token', async () => {
    await mount()
    api.disconnect.mockRejectedValueOnce(
      new ApiError('Manage AI connections from the Horizon website', 403),
    )
    await confirm('a')

    expect(latest.confirmError).toBe('You can manage AI connections only from the Horizon website.')
  })

  it('reports a list failure and retries', async () => {
    api.list.mockRejectedValueOnce(new ApiError('boom', 500))
    await mount()
    expect(latest.listError).toBe("Connected apps couldn't load.")

    await act(async () => latest.retry())

    expect(latest.listError).toBeNull()
    expect(latest.items).toHaveLength(2)
  })

  it('says how long to wait on a 429 list', async () => {
    api.list.mockRejectedValueOnce(new ApiError('slow', 429, 5000))
    await mount()

    expect(latest.listError).toBe('Too many requests. Try again in 5 seconds.')
  })

  it('starts empty for a different viewer and ignores an earlier answer still in flight', async () => {
    let releaseFirst: (rows: ApiMcpConnection[]) => void = () => undefined
    let releaseSecond: (rows: ApiMcpConnection[]) => void = () => undefined
    api.list
      .mockReset()
      .mockImplementationOnce(
        () => new Promise<ApiMcpConnection[]>((resolve) => (releaseFirst = resolve)),
      )
      .mockImplementationOnce(
        () => new Promise<ApiMcpConnection[]>((resolve) => (releaseSecond = resolve)),
      )
    await mount()
    expect(latest.loading).toBe(true)

    auth.user = { id: 2 }
    await mount()
    expect(latest.items).toEqual([])
    expect(latest.loading).toBe(true)

    // The first viewer's answer arrives late and is dropped.
    await act(async () => releaseFirst([row('late', 'Previous viewer')]))
    expect(latest.items).toEqual([])
    expect(latest.loading).toBe(true)

    await act(async () => releaseSecond([row('z', 'Other')]))
    expect(latest.items.map((item) => item.name)).toEqual(['Other'])
  })

  it('shows nothing of the previous viewer in the very first frame after a switch', async () => {
    await mount()
    expect(latest.items).toHaveLength(2)
    const frames: number[] = []
    const Spy = () => {
      frames.push(useMcpConnections({ api }).items.length)
      return null
    }
    auth.user = { id: 2 }
    api.list.mockImplementation(() => new Promise(() => undefined))
    await act(async () => root.render(<Spy />))

    expect(frames[0]).toBe(0)
  })

  it('does not load for a signed-out viewer', async () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await mount()

    expect(api.list).not.toHaveBeenCalled()
    expect(latest.loading).toBe(false)
  })
})

// @vitest-environment jsdom

import { StrictMode, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { AuthStatus } from '../../core/types/auth.types'
import { NotificationCountProvider, useNotificationCount } from './NotificationCountContext'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 1 },
  status: AuthStatus.AUTHENTICATED,
}

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => auth,
}))

type Value = ReturnType<typeof useNotificationCount>
let latest: Value

const Probe = () => {
  latest = useNotificationCount()
  return <p>{latest.count}</p>
}

let visibility: 'visible' | 'hidden' = 'visible'
const setVisibility = (value: 'visible' | 'hidden') => {
  visibility = value
  document.dispatchEvent(new Event('visibilitychange'))
}

const MINUTE = 60_000

describe('NotificationCountProvider', () => {
  let container: HTMLDivElement
  let root: Root
  const getUnreadCount = vi.fn()

  const tree = () => (
    <NotificationCountProvider service={{ getUnreadCount }}>
      <Probe />
    </NotificationCountProvider>
  )
  const render = () => act(async () => root.render(tree()))
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    visibility = 'visible'
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    })
    auth.user = { id: 1 }
    auth.status = AuthStatus.AUTHENTICATED
    getUnreadCount.mockReset()
    getUnreadCount.mockResolvedValue(3)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('asks once on sign-in and every minute while visible', async () => {
    await render()

    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    expect(latest.count).toBe(3)
    await tick(MINUTE - 1)
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    await tick(1)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    await tick(MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
  })

  it('never asks for a guest', async () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await render()
    await tick(5 * MINUTE)

    expect(getUnreadCount).not.toHaveBeenCalled()
    expect(latest.count).toBe(0)
  })

  it('sends nothing while hidden and asks once when it becomes visible again', async () => {
    visibility = 'hidden'
    await render()
    await tick(3 * MINUTE)
    expect(getUnreadCount).not.toHaveBeenCalled()

    await act(async () => setVisibility('visible'))
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
  })

  it('stops while hidden and resumes after the remaining time', async () => {
    await render()
    expect(getUnreadCount).toHaveBeenCalledTimes(1)

    await tick(20_000)
    await act(async () => setVisibility('hidden'))
    await tick(5 * MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(1)

    // The minute is long over, so coming back asks at once, and only once for flipping again.
    await act(async () => setVisibility('visible'))
    expect(getUnreadCount).toHaveBeenCalledTimes(2)

    await tick(10_000)
    await act(async () => setVisibility('hidden'))
    await act(async () => setVisibility('visible'))
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    await tick(MINUTE - 10_000)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
  })

  it('aborts the request in flight when the tab is hidden', async () => {
    let signal: AbortSignal | undefined
    getUnreadCount.mockImplementation((options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise(() => undefined)
    })
    await render()
    expect(signal?.aborted).toBe(false)

    await act(async () => setVisibility('hidden'))

    expect(signal?.aborted).toBe(true)
  })

  it('aborts and stops on sign-out', async () => {
    let signal: AbortSignal | undefined
    getUnreadCount.mockImplementation((options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise(() => undefined)
    })
    await render()
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await render()
    await tick(5 * MINUTE)

    expect(signal?.aborted).toBe(true)
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    expect(latest.count).toBe(0)
  })

  it('aborts the request in flight on unmount and sends nothing after', async () => {
    let signal: AbortSignal | undefined
    getUnreadCount.mockImplementation((options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise(() => undefined)
    })
    await render()
    act(() => root.unmount())
    await tick(5 * MINUTE)

    expect(signal?.aborted).toBe(true)
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    root = createRoot(container)
  })

  it('draws 0 from the first render for another viewer, never the previous count', async () => {
    const seen: number[] = []
    const Recorder = () => {
      const value = useNotificationCount()
      seen.push(value.count)
      return null
    }
    const recorded = () => (
      <NotificationCountProvider service={{ getUnreadCount }}>
        <Recorder />
      </NotificationCountProvider>
    )
    await act(async () => root.render(recorded()))
    expect(seen[seen.length - 1]).toBe(3)

    getUnreadCount.mockReturnValue(new Promise(() => undefined))
    const before = seen.length
    auth.user = { id: 2 }
    await act(async () => root.render(recorded()))

    expect(seen.length).toBeGreaterThan(before)
    expect(seen.slice(before).every((value) => value === 0)).toBe(true)
  })

  it('does not carry the count to another viewer', async () => {
    await render()
    expect(latest.count).toBe(3)
    getUnreadCount.mockReturnValue(new Promise(() => undefined))
    auth.user = { id: 2 }
    await render()

    expect(latest.count).toBe(0)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
  })

  it('does not ask for the count after a mark read', async () => {
    getUnreadCount.mockResolvedValue(5)
    await render()
    act(() => latest.markedOne(1))
    expect(latest.count).toBe(4)
    act(() => latest.markedOne(2))
    expect(latest.count).toBe(2)
    act(() => latest.markedAll())
    expect(latest.count).toBe(0)

    expect(getUnreadCount).toHaveBeenCalledTimes(1)
  })

  it('does not decrement from 100', async () => {
    getUnreadCount.mockResolvedValue(100)
    await render()
    act(() => latest.markedOne(1))

    expect(latest.count).toBe(100)
  })

  it('keeps the last count on a 429 and waits for Retry-After', async () => {
    await render()
    getUnreadCount.mockRejectedValueOnce(new ApiError('slow down', 429, 150_000))
    await tick(MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    expect(latest.count).toBe(3)

    await tick(150_000 - 1)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    await tick(1)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
  })

  it('backs off after failures, keeps the count and recovers', async () => {
    await render()
    getUnreadCount
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
    await tick(MINUTE)
    expect(latest.count).toBe(3)
    await tick(MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
    // The second failure doubled the wait.
    await tick(2 * MINUTE - 1)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
    getUnreadCount.mockResolvedValue(6)
    await tick(1)
    expect(getUnreadCount).toHaveBeenCalledTimes(4)
    expect(latest.count).toBe(6)
    await tick(MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(5)
  })

  it('backs off on a 401 that did not end the session, keeping the badge', async () => {
    await render()
    getUnreadCount.mockRejectedValueOnce(new ApiError('unauthorized', 401))
    await tick(MINUTE)
    expect(latest.count).toBe(3)
    await tick(MINUTE - 1)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    await tick(1)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
  })

  it('five quick visibility flips send one request, not one per flip', async () => {
    await render()
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    for (let flip = 0; flip < 5; flip += 1) {
      await act(async () => setVisibility('hidden'))
      await act(async () => setVisibility('visible'))
    }
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    await tick(MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
  })

  it('does not re-ask at once when a hidden tab aborted a request moments ago', async () => {
    getUnreadCount.mockImplementation(() => new Promise(() => undefined))
    await render()
    await act(async () => setVisibility('hidden'))
    await act(async () => setVisibility('visible'))

    expect(getUnreadCount).toHaveBeenCalledTimes(1)
  })

  it('keeps a long Retry-After across hide and show', async () => {
    await render()
    getUnreadCount.mockRejectedValueOnce(new ApiError('slow', 429, 180_000))
    await tick(MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)

    await tick(30_000)
    await act(async () => setVisibility('hidden'))
    await act(async () => setVisibility('visible'))
    await tick(2 * MINUTE)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    await tick(30_000)
    expect(getUnreadCount).toHaveBeenCalledTimes(3)
  })

  it('drops an answer that was in flight across a local mark and asks again soon', async () => {
    let release!: (value: number) => void
    getUnreadCount.mockReturnValueOnce(new Promise<number>((resolve) => (release = resolve)))
    await render()
    act(() => latest.markedAll())
    await act(async () => release(5))

    expect(latest.count).toBe(0)
    expect(latest.announcement).toBe('')
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    await tick(10_000)
    expect(getUnreadCount).toHaveBeenCalledTimes(2)
    expect(latest.count).toBe(3)
  })

  it('does not announce a rise when a mark ran before the first poll answered', async () => {
    visibility = 'hidden'
    await render()
    act(() => latest.markedOne(1))
    await act(async () => setVisibility('visible'))

    expect(latest.count).toBe(3)
    expect(latest.announcement).toBe('')
  })

  it('survives a StrictMode double mount with one live poller', async () => {
    act(() => root.unmount())
    root = createRoot(container)
    await act(async () =>
      root.render(
        <StrictMode>
          <NotificationCountProvider service={{ getUnreadCount }}>
            <Probe />
          </NotificationCountProvider>
        </StrictMode>,
      ),
    )
    expect(latest.count).toBe(3)
    const first = getUnreadCount.mock.calls.length
    await tick(MINUTE)
    expect(getUnreadCount.mock.calls.length).toBe(first + 1)
    await tick(MINUTE)
    expect(getUnreadCount.mock.calls.length).toBe(first + 2)
  })

  it('announces a rise and nothing else', async () => {
    getUnreadCount.mockResolvedValueOnce(2).mockResolvedValueOnce(2).mockResolvedValueOnce(4)
    await render()
    expect(latest.announcement).toBe('')
    await tick(MINUTE)
    expect(latest.announcement).toBe('')
    await tick(MINUTE)
    expect(latest.announcement).toBe('You have 4 unread notifications.')
  })

  it('reads as no notifications without a provider', () => {
    act(() => root.render(<Probe />))

    expect(latest.count).toBe(0)
    expect(() => latest.markedOne()).not.toThrow()
  })
})

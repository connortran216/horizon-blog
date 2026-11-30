// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { AuthStatus } from '../../core/types/auth.types'
import type { NotificationItem, NotificationPage } from './notifications.types'
import { useNotificationsPage } from './useNotificationsPage'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 1 },
  status: AuthStatus.AUTHENTICATED,
}
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))

const count = vi.hoisted(() => ({ count: 0, markedOne: vi.fn(), markedAll: vi.fn() }))
vi.mock('./NotificationCountContext', () => ({
  useNotificationCount: () => count,
}))

const item = (id: number, patch: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  memberIds: [id],
  unreadIds: patch.read ? [] : [id],
  type: 'post_published',
  read: false,
  createdAt: '2026-12-03T08:15:00Z',
  actorCount: 1,
  actors: [{ id: 100 + id, name: `Actor ${id}` }],
  post: { id: id + 500, title: `Post ${id}`, href: `/blog/p${id}` },
  ...patch,
})
const page = (items: NotificationItem[], more?: number, maxId?: number): NotificationPage => ({
  items,
  maxId: maxId ?? items.reduce((max, entry) => Math.max(max, entry.id), 0),
  hasMore: more !== undefined,
  nextBefore: more,
})

type Hook = ReturnType<typeof useNotificationsPage>
let latest: Hook

describe('useNotificationsPage', () => {
  let container: HTMLDivElement
  let root: Root
  const service = {
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  }
  const Probe = () => {
    latest = useNotificationsPage({ service })
    return null
  }
  const mount = () => act(async () => root.render(<Probe />))
  const flush = () => act(async () => undefined)

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    auth.user = { id: 1 }
    auth.status = AuthStatus.AUTHENTICATED
    count.count = 0
    count.markedOne.mockReset()
    count.markedAll.mockReset()
    service.list.mockReset()
    service.markRead.mockReset().mockResolvedValue(undefined)
    service.markAllRead.mockReset().mockResolvedValue(undefined)
    service.list.mockResolvedValue(page([item(9), item(8, { read: true })], 7))
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('loads the first page', async () => {
    await mount()

    expect(service.list).toHaveBeenCalledWith(expect.objectContaining({ limit: 20 }))
    expect(latest.loading).toBe(false)
    expect(latest.items.map((entry) => entry.id)).toEqual([9, 8])
    expect(latest.hasMore).toBe(true)
  })

  it('appends older items with before and moves focus to the first new one', async () => {
    await mount()
    service.list.mockResolvedValueOnce(page([item(7), item(6)]))
    await act(async () => latest.showOlder())

    expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 20, before: 7 }))
    expect(latest.items.map((entry) => entry.id)).toEqual([9, 8, 7, 6])
    expect(latest.focusId).toBe(7)
    expect(latest.hasMore).toBe(false)
  })

  it('keeps the loaded items when showing older fails', async () => {
    await mount()
    service.list.mockRejectedValueOnce(new Error('boom'))
    await act(async () => latest.showOlder())

    expect(latest.items).toHaveLength(2)
    expect(latest.moreFailure).toEqual({ kind: 'error' })
    expect(latest.hasMore).toBe(true)
  })

  it('marks an unread item read once on open', async () => {
    await mount()
    act(() => latest.open(latest.items[0]))
    act(() => latest.open(latest.items[0]))

    expect(service.markRead).toHaveBeenCalledTimes(1)
    expect(service.markRead).toHaveBeenCalledWith(9)
    expect(count.markedOne).toHaveBeenCalledTimes(1)
    expect(count.markedOne).toHaveBeenCalledWith(1)
    expect(latest.items[0].read).toBe(true)
  })

  it('does nothing when an already read item is opened', async () => {
    await mount()
    act(() => latest.open(latest.items[1]))

    expect(service.markRead).not.toHaveBeenCalled()
    expect(count.markedOne).not.toHaveBeenCalled()
  })

  it('marks every unread group of a merged item', async () => {
    service.list.mockResolvedValue(page([item(9), item(4, { post: item(9).post })]))
    await mount()
    expect(latest.items).toHaveLength(1)
    act(() => latest.open(latest.items[0]))

    expect(service.markRead.mock.calls.map(([id]) => id)).toEqual([9, 4])
    expect(count.markedOne).toHaveBeenCalledWith(2)
  })

  it('marks and counts only the unread groups of a mixed merged item', async () => {
    service.list.mockResolvedValue(page([item(9, { read: true }), item(4, { post: item(9).post })]))
    await mount()
    expect(latest.items).toHaveLength(1)
    act(() => latest.open(latest.items[0]))

    expect(service.markRead.mock.calls.map(([id]) => id)).toEqual([4])
    expect(count.markedOne).toHaveBeenCalledWith(1)
  })

  it('focuses no row when the older page merges into rows already shown', async () => {
    await mount()
    service.list.mockResolvedValueOnce(page([item(3, { post: item(9).post })]))
    await act(async () => latest.showOlder())

    expect(latest.items.map((entry) => entry.id)).toEqual([9, 8])
    expect(latest.items[0].memberIds).toEqual([9, 3])
    expect(latest.focusId).toBeUndefined()
  })

  it('ignores a 404 on mark read', async () => {
    service.markRead.mockRejectedValue(new ApiError('gone', 404))
    await mount()
    act(() => latest.open(latest.items[0]))
    await flush()

    expect(console.error).not.toHaveBeenCalled()
    expect(latest.items[0].read).toBe(true)
  })

  it('marks all up to the newest loaded id', async () => {
    await mount()
    await act(async () => void (await latest.markAll()))

    expect(service.markAllRead).toHaveBeenCalledWith(9)
    expect(latest.items.every((entry) => entry.read)).toBe(true)
    expect(count.markedAll).toHaveBeenCalledTimes(1)
    expect(latest.announcement).toBe('Marked 1 as read')
  })

  it('never sends an unbounded read-all: an empty page has nothing to bound it', async () => {
    service.list.mockResolvedValue(page([]))
    count.count = 1
    await mount()
    expect(latest.canMarkAll).toBe(false)
    await act(async () => void (await latest.markAll()))

    expect(service.markAllRead).not.toHaveBeenCalled()
  })

  it('bounds read-all by the highest id of the raw page, skipped kinds included', async () => {
    service.list.mockResolvedValue(page([item(8)], undefined, 50))
    await mount()
    await act(async () => void (await latest.markAll()))

    expect(service.markAllRead).toHaveBeenCalledWith(50)
  })

  it('announces the number the server marked, and again for the same text', async () => {
    service.markAllRead.mockResolvedValue(3)
    await mount()
    await act(async () => void (await latest.markAll()))
    expect(latest.announcement).toBe('Marked 3 as read')

    let release!: (value: number) => void
    service.markAllRead.mockReturnValueOnce(new Promise<number>((resolve) => (release = resolve)))
    let done!: Promise<boolean>
    await act(async () => {
      done = latest.markAll()
    })
    // Emptied while the request runs, so the same words are a new announcement afterwards.
    expect(latest.announcement).toBe('')
    await act(async () => {
      release(3)
      await done
    })
    expect(latest.announcement).toBe('Marked 3 as read')
  })

  it('resolves true on success and false on failure', async () => {
    await mount()
    let ok = false
    await act(async () => {
      ok = await latest.markAll()
    })
    expect(ok).toBe(true)
    service.markAllRead.mockRejectedValue(new Error('boom'))
    await act(async () => {
      ok = await latest.markAll()
    })
    expect(ok).toBe(false)
  })

  it('passes an abort signal to Show older and keeps it off during a 429 wait', async () => {
    vi.useFakeTimers()
    await mount()
    service.list.mockRejectedValueOnce(new ApiError('slow', 429, 5000))
    await act(async () => latest.showOlder())

    expect(service.list.mock.calls[service.list.mock.calls.length - 1][0].signal).toBeInstanceOf(
      AbortSignal,
    )
    expect(latest.moreWaiting).toBe(true)
    const calls = service.list.mock.calls.length
    await act(async () => latest.showOlder())
    expect(service.list.mock.calls.length).toBe(calls)

    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)))
    expect(latest.moreWaiting).toBe(false)
  })

  it('aborts Show older when the viewer changes and resets its busy state', async () => {
    await mount()
    let signal: AbortSignal | undefined
    service.list.mockImplementationOnce((options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise(() => undefined)
    })
    await act(async () => latest.showOlder())
    expect(latest.loadingMore).toBe(true)

    service.list.mockResolvedValue(page([item(3)]))
    auth.user = { id: 2 }
    await mount()

    expect(signal?.aborted).toBe(true)
    expect(latest.loadingMore).toBe(false)
    expect(latest.focusId).toBeUndefined()
  })

  it('keeps items unread when mark all fails', async () => {
    service.markAllRead.mockRejectedValue(new Error('boom'))
    await mount()
    await act(async () => void (await latest.markAll()))

    expect(latest.items[0].read).toBe(false)
    expect(latest.markAllFailed).toBe(true)
    expect(count.markedAll).not.toHaveBeenCalled()
  })

  it('enables mark all while a loaded item is unread or the count is above 0', async () => {
    service.list.mockResolvedValue(page([item(8, { read: true })]))
    await mount()
    expect(latest.canMarkAll).toBe(false)

    count.count = 4
    await mount()
    expect(latest.canMarkAll).toBe(true)
  })

  it('shows the wait on 429 and enables Try again after it', async () => {
    vi.useFakeTimers()
    service.list.mockRejectedValueOnce(new ApiError('slow', 429, 12_000))
    await mount()

    expect(latest.failure).toEqual({ kind: 'rate-limited', waitMs: 12_000 })
    expect(latest.waiting).toBe(true)
    await act(async () => void (await vi.advanceTimersByTimeAsync(12_000)))
    expect(latest.waiting).toBe(false)

    service.list.mockResolvedValueOnce(page([item(3)]))
    await act(async () => latest.retry())
    expect(latest.failure).toBeNull()
    expect(latest.items.map((entry) => entry.id)).toEqual([3])
  })

  it('shows an error for any other failure', async () => {
    service.list.mockRejectedValueOnce(new Error('offline'))
    await mount()

    expect(latest.failure).toEqual({ kind: 'error' })
    expect(latest.loading).toBe(false)
  })

  it('draws nothing of the previous viewer from the first render after a switch', async () => {
    const renders: Array<{ id: number; ids: number[]; loading: boolean }> = []
    const Recorder = () => {
      const view = useNotificationsPage({ service })
      renders.push({
        id: auth.user?.id ?? 0,
        ids: view.items.map((entry) => entry.id),
        loading: view.loading,
      })
      return null
    }
    await act(async () => root.render(<Recorder />))
    expect(renders[renders.length - 1]).toMatchObject({ id: 1, ids: [9, 8], loading: false })

    service.list.mockReturnValue(new Promise(() => undefined))
    const before = renders.length
    auth.user = { id: 2 }
    await act(async () => root.render(<Recorder />))

    const after = renders.slice(before)
    expect(after.length).toBeGreaterThan(0)
    for (const entry of after) {
      expect(entry.id).toBe(2)
      expect(entry.ids).toEqual([])
      expect(entry.loading).toBe(true)
    }
  })

  it('aborts the first request on unmount and loads nothing for a guest', async () => {
    let signal: AbortSignal | undefined
    service.list.mockImplementation((options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise(() => undefined)
    })
    await mount()
    act(() => root.unmount())
    expect(signal?.aborted).toBe(true)

    root = createRoot(container)
    service.list.mockClear()
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await mount()
    expect(service.list).not.toHaveBeenCalled()
  })
})

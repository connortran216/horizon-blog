// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import { AuthStatus } from '../../core/types/auth.types'
import { createFollowStore, followerCountOf, useFollowState, type FollowStore } from './followStore'
import type { ApiFollowState } from './follow.types'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 1 },
  status: AuthStatus.AUTHENTICATED,
}

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => auth,
}))

const answer = (following: boolean, count: number, id = 9): ApiFollowState => ({
  user_id: id,
  following,
  follower_count: count,
})

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}
const deferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const makeStore = (now?: () => number) => {
  const api = {
    getFollowState: vi.fn(async (id: number) => answer(false, 5, id)),
    follow: vi.fn(async (id: number) => answer(true, 6, id)),
    unfollow: vi.fn(async (id: number) => answer(false, 5, id)),
  }
  const onChanged = vi.fn()

  return { api, onChanged, store: createFollowStore({ api, onChanged, now }) }
}

let container: HTMLDivElement
let root: Root
let latest: Array<ReturnType<typeof useFollowState>> = []

const Probe = ({
  store,
  authorId = 9,
  initialCount,
}: {
  store: FollowStore
  authorId?: number
  initialCount?: number
}) => {
  const state = useFollowState(authorId, { store, initialCount })
  latest.push(state)
  return <p>{state.entry.state?.following ? 'following' : 'not following'}</p>
}

const mount = async (ui: React.ReactElement) => act(async () => root.render(ui))
const flush = () => act(async () => undefined)
const last = () => latest[latest.length - 1]

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  auth.user = { id: 1 }
  auth.status = AuthStatus.AUTHENTICATED
  latest = []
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

describe('follow store', () => {
  it('sends one GET per author for two subscribers', async () => {
    const { store, api } = makeStore()

    await mount(
      <>
        <Probe store={store} />
        <Probe store={store} />
      </>,
    )
    await flush()

    expect(api.getFollowState).toHaveBeenCalledTimes(1)
    expect(last().entry.state).toEqual({ following: false, followerCount: 5 })
  })

  it('sends no GET for a guest', async () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    const { store, api } = makeStore()

    await mount(<Probe store={store} />)
    await flush()

    expect(api.getFollowState).not.toHaveBeenCalled()
    store.toggle(9, 'a')
    expect(api.follow).not.toHaveBeenCalled()
  })

  it('sends no GET for your own id', async () => {
    const { store, api } = makeStore()

    await mount(<Probe store={store} authorId={1} />)
    await flush()

    expect(api.getFollowState).not.toHaveBeenCalled()
  })

  it('flips at once, sends one request and takes the server answer', async () => {
    const { store, api, onChanged } = makeStore()
    const pending = deferred<ApiFollowState>()
    api.follow.mockReturnValueOnce(pending.promise)
    await mount(<Probe store={store} />)
    await flush()

    act(() => store.toggle(9, 'a'))

    expect(last().entry.state).toEqual({ following: true, followerCount: 6 })
    expect(last().entry.busy).toBe(true)

    await act(async () => pending.resolve(answer(true, 8)))

    expect(last().entry.busy).toBe(false)
    expect(last().entry.state).toEqual({ following: true, followerCount: 8 })
    expect(last().entry.notice).toEqual({ source: 'a', value: { kind: 'followed' } })
    expect(onChanged).toHaveBeenCalledWith(9)
    expect(api.follow).toHaveBeenCalledTimes(1)
  })

  it('unfollows with a DELETE', async () => {
    const { store, api } = makeStore()
    api.getFollowState.mockResolvedValueOnce(answer(true, 6))
    await mount(<Probe store={store} />)
    await flush()

    await act(async () => store.toggle(9, 'a'))

    expect(api.unfollow).toHaveBeenCalledTimes(1)
    expect(last().entry.state?.following).toBe(false)
  })

  it('ignores a second toggle while one is in flight', async () => {
    const { store, api } = makeStore()
    api.follow.mockReturnValueOnce(deferred<ApiFollowState>().promise)
    await mount(<Probe store={store} />)
    await flush()

    act(() => store.toggle(9, 'a'))
    act(() => store.toggle(9, 'a'))

    expect(api.follow).toHaveBeenCalledTimes(1)
    expect(api.unfollow).not.toHaveBeenCalled()
  })

  it('keeps two buttons for the same author equal', async () => {
    const { store } = makeStore()
    await mount(
      <>
        <Probe store={store} />
        <Probe store={store} />
      </>,
    )
    await flush()
    latest = []

    await act(async () => store.toggle(9, 'a'))

    const [first, second] = latest.slice(-2)
    expect(first.entry.state).toEqual(second.entry.state)
    expect(first.entry.state?.following).toBe(true)
  })

  it('rolls back and blocks for the wait on 429', async () => {
    vi.useFakeTimers()
    const { store, api } = makeStore()
    api.follow.mockRejectedValueOnce(new ApiError('slow', 429, 4000))
    await mount(<Probe store={store} />)
    await act(async () => vi.advanceTimersByTimeAsync(0))

    await act(async () => store.toggle(9, 'a'))

    expect(last().entry.state).toEqual({ following: false, followerCount: 5 })
    expect(last().entry.blocked).toBe(true)
    expect(last().entry.notice).toEqual({
      source: 'a',
      value: { kind: 'rate-limited', waitMs: 4000 },
    })

    act(() => store.toggle(9, 'a'))
    expect(api.follow).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTimeAsync(4000))
    expect(last().entry.blocked).toBe(false)
  })

  it('waits 3000 ms when the 429 carries no Retry-After', async () => {
    vi.useFakeTimers()
    const { store, api } = makeStore()
    api.follow.mockRejectedValueOnce(new ApiError('slow', 429))
    await mount(<Probe store={store} />)
    await act(async () => vi.advanceTimersByTimeAsync(0))
    await act(async () => store.toggle(9, 'a'))

    await act(async () => vi.advanceTimersByTimeAsync(2999))
    expect(last().entry.blocked).toBe(true)
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(last().entry.blocked).toBe(false)
  })

  it('rolls back on a network failure and disables for a missing writer', async () => {
    const { store, api } = makeStore()
    api.follow.mockRejectedValueOnce(new Error('network'))
    await mount(<Probe store={store} />)
    await flush()

    await act(async () => store.toggle(9, 'a'))
    expect(last().entry.state?.following).toBe(false)
    expect(last().entry.notice?.value.kind).toBe('error')
    expect(last().entry.blocked).toBe(false)

    api.follow.mockRejectedValueOnce(new ApiError('gone', 404))
    await act(async () => store.toggle(9, 'a'))
    expect(last().entry.gone).toBe(true)
    expect(last().entry.state?.following).toBe(false)
  })

  it('keeps a click working when the GET fails', async () => {
    const { store, api } = makeStore()
    api.getFollowState.mockRejectedValueOnce(new Error('down'))
    await mount(<Probe store={store} initialCount={2} />)
    await flush()

    expect(last().entry.state).toBeUndefined()
    expect(last().followerCount).toBe(2)

    await act(async () => store.toggle(9, 'a'))

    expect(api.follow).toHaveBeenCalledTimes(1)
    expect(last().entry.state).toEqual({ following: true, followerCount: 6 })
  })

  it('clears on sign-out', async () => {
    const { store } = makeStore()
    await mount(<Probe store={store} />)
    await flush()
    expect(last().entry.state).toBeDefined()

    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await mount(<Probe store={store} />)
    await flush()

    expect(last().entry.state).toBeUndefined()
  })

  it('ignores an answer after reset', async () => {
    const { store, api } = makeStore()
    const pending = deferred<ApiFollowState>()
    api.follow.mockReturnValueOnce(pending.promise)
    await mount(<Probe store={store} />)
    await flush()
    act(() => store.toggle(9, 'a'))

    act(() => store.reset())
    await act(async () => pending.resolve(answer(true, 99)))

    expect(store.getEntry(9).state).toBeUndefined()
  })

  it('shows nothing of the previous viewer on the first render after a switch', async () => {
    const { store, api } = makeStore()
    api.getFollowState.mockResolvedValue(answer(true, 6))
    await mount(<Probe store={store} />)
    await flush()
    expect(last().entry.state?.following).toBe(true)
    act(() => root.unmount())
    root = createRoot(container)

    // Viewer 1 signs out with no follow UI mounted, then viewer 2 signs in.
    store.bindViewer(null)
    auth.user = { id: 2 }
    latest = []
    api.getFollowState.mockResolvedValue(answer(false, 6))
    await mount(<Probe store={store} />)

    expect(latest[0].entry.state).toBeUndefined()
    expect(container.textContent).toBe('not following')
  })

  it('hides a previous viewer even when nothing reset the store', async () => {
    const { store } = makeStore()
    await mount(<Probe store={store} />)
    await flush()
    act(() => root.unmount())
    root = createRoot(container)

    auth.user = { id: 2 }
    latest = []
    await mount(<Probe store={store} />)

    expect(latest[0].entry.state).toBeUndefined()
  })

  it('refetches a known state once it is older than the window', async () => {
    let clock = 0
    const { store, api } = makeStore(() => clock)
    await mount(<Probe store={store} />)
    await flush()
    expect(api.getFollowState).toHaveBeenCalledTimes(1)

    clock = 10_000
    act(() => store.load(9))
    expect(api.getFollowState).toHaveBeenCalledTimes(1)

    clock = 31_000
    await act(async () => store.load(9))
    expect(api.getFollowState).toHaveBeenCalledTimes(2)
  })

  it('prefers the fresher count between the profile and the follow state', () => {
    const base = { stateSeq: 0, initialSeq: 0, loading: false, fetching: false, busy: false }
    const entry = { ...base, version: 0, gone: false, blocked: false }

    expect(
      followerCountOf({
        ...entry,
        state: { following: false, followerCount: 5 },
        stateSeq: 2,
        initialSeq: 1,
        initialCount: 9,
      }),
    ).toBe(5)
    expect(
      followerCountOf({
        ...entry,
        state: { following: false, followerCount: 5 },
        stateSeq: 1,
        initialSeq: 2,
        initialCount: 9,
      }),
    ).toBe(9)
    expect(followerCountOf({ ...entry, initialCount: 9 })).toBe(9)
  })

  it('ignores a click while the first GET is in flight', async () => {
    const { store, api } = makeStore()
    const late = deferred<ApiFollowState>()
    api.getFollowState.mockReturnValueOnce(late.promise)
    await mount(<Probe store={store} />)
    // The first GET is in flight: a click is ignored while it loads.
    act(() => store.toggle(9, 'a'))
    expect(api.follow).not.toHaveBeenCalled()
    await act(async () => late.resolve(answer(false, 5)))
    await act(async () => store.toggle(9, 'a'))
    expect(last().entry.state).toEqual({ following: true, followerCount: 6 })
  })

  it('skips a GET answer when a toggle started after the GET', async () => {
    let clock = 0
    const { store, api } = makeStore(() => clock)
    await mount(<Probe store={store} />)
    await flush()
    const refresh = deferred<ApiFollowState>()
    api.getFollowState.mockReturnValueOnce(refresh.promise)
    clock = 40_000
    act(() => store.load(9))
    await act(async () => store.toggle(9, 'a'))
    expect(last().entry.state).toEqual({ following: true, followerCount: 6 })

    await act(async () => refresh.resolve(answer(false, 1)))

    expect(last().entry.state).toEqual({ following: true, followerCount: 6 })
  })

  it('rolls a failed first click back to unknown so a later mount asks again', async () => {
    const { store, api } = makeStore()
    api.getFollowState.mockRejectedValueOnce(new Error('down'))
    await mount(<Probe store={store} />)
    await flush()
    api.follow.mockRejectedValueOnce(new Error('down'))

    await act(async () => store.toggle(9, 'a'))

    expect(last().entry.state).toBeUndefined()
    expect(last().entry.fetchedAt).toBeUndefined()
    await act(async () => store.load(9))
    expect(api.getFollowState).toHaveBeenCalledTimes(2)
  })

  it('treats a GET 404 as gone and remembers a failed GET', async () => {
    const { store, api } = makeStore()
    api.getFollowState.mockRejectedValueOnce(new ApiError('gone', 404))
    await mount(
      <>
        <Probe store={store} />
        <Probe store={store} initialCount={4} />
      </>,
    )
    await flush()
    await mount(<Probe store={store} initialCount={7} />)
    await flush()

    expect(last().entry.gone).toBe(true)
    expect(api.getFollowState).toHaveBeenCalledTimes(1)
  })

  it('blocks every author after a 429 and clears the message when the wait ends', async () => {
    vi.useFakeTimers()
    const { store, api } = makeStore()
    api.follow.mockRejectedValueOnce(new ApiError('slow', 429, 4000))
    await mount(<Probe store={store} />)
    await act(async () => vi.advanceTimersByTimeAsync(0))
    await act(async () => store.toggle(9, 'a'))
    expect(store.getEntry(9).notice?.value.kind).toBe('rate-limited')

    expect(store.getEntry(42).blocked).toBe(true)
    store.toggle(42, 'a')
    expect(api.follow).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTimeAsync(4000))

    expect(store.getEntry(42).blocked).toBe(false)
    expect(store.getEntry(9).blocked).toBe(false)
    expect(store.getEntry(9).notice).toBeUndefined()
  })

  it('disables for a forbidden writer', async () => {
    const { store, api } = makeStore()
    api.follow.mockRejectedValueOnce(new ApiError('no', 403))
    await mount(<Probe store={store} />)
    await flush()

    await act(async () => store.toggle(9, 'a'))

    expect(last().entry.gone).toBe(true)
    expect(last().entry.notice?.value.kind).toBe('forbidden')
  })

  it('sends no GET for an out-of-range author id', async () => {
    const { store, api } = makeStore()

    await mount(<Probe store={store} authorId={2_147_483_648} />)
    await flush()

    expect(api.getFollowState).not.toHaveBeenCalled()
  })

  it('invalidates cached profiles even when the viewer changed before the answer', async () => {
    const { store, api, onChanged } = makeStore()
    const pending = deferred<ApiFollowState>()
    api.follow.mockReturnValueOnce(pending.promise)
    await mount(<Probe store={store} />)
    await flush()
    act(() => store.toggle(9, 'a'))
    act(() => store.reset())

    await act(async () => pending.resolve(answer(true, 8)))

    expect(onChanged).toHaveBeenCalledWith(9)
  })
})

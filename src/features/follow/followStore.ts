/**
 * One follow state per author for the whole page, shared by every button that shows it (post
 * header, end-of-post block, author page). `GET /users/{id}/follow` is sent once per author and
 * only for a signed-in viewer; a click flips the state at once, sends one POST or DELETE, then
 * takes the server's answer, or restores what the reader saw when the request fails.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react'

import { getBlogService } from '../../core'
import { AuthStatus } from '../../core/types/auth.types'
import { useAuth } from '../../context/AuthContext'
import { followApi, type FollowApi } from './follow.api'
import { followFailure, followWaitMs, optimisticToggle, rollback, settle } from './follow.logic'
import type { FollowFailureKind, FollowState } from './follow.types'

export type FollowNotice =
  | { kind: 'followed' | 'unfollowed' }
  | { kind: FollowFailureKind; waitMs?: number }

export interface FollowEntry {
  /** Known state, or `undefined` until the GET (or a click) has answered. */
  state?: FollowState
  /** The author's follower count from another source, used until the server answers. */
  initialCount?: number
  loading: boolean
  busy: boolean
  /** The author is gone: the button stays disabled. */
  gone: boolean
  /** The 429 wait is running. */
  blocked: boolean
  /** Which button the notice belongs to, so only that one announces it. */
  notice?: { source: string; value: FollowNotice }
}

const EMPTY: FollowEntry = { loading: false, busy: false, gone: false, blocked: false }

export interface FollowStoreDeps {
  api: Pick<FollowApi, 'getFollowState' | 'follow' | 'unfollow'>
  /** Called after a follow or unfollow settled, so cached public profiles are refetched. */
  onChanged?: (authorId: number) => void
}

export const createFollowStore = ({ api, onChanged }: FollowStoreDeps) => {
  let entries = new Map<number, FollowEntry>()
  let viewerId: number | null = null
  /** Bumped on every reset so an answer to an older viewer is dropped. */
  let epoch = 0
  const listeners = new Set<() => void>()
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const emit = () => listeners.forEach((listener) => listener())

  const read = (id: number): FollowEntry => entries.get(id) ?? EMPTY

  const write = (id: number, patch: Partial<FollowEntry>) => {
    entries = new Map(entries).set(id, { ...read(id), ...patch })
    emit()
  }

  const reset = () => {
    epoch += 1
    timers.forEach(clearTimeout)
    timers.clear()
    entries = new Map()
    emit()
  }

  /** Tell the store who is looking; a different viewer starts from nothing. */
  const bindViewer = (id: number | null) => {
    if (id === viewerId) return
    viewerId = id
    reset()
  }

  const load = (id: number, initialCount?: number) => {
    const entry = read(id)
    if (initialCount !== undefined && entry.initialCount !== initialCount) {
      write(id, { initialCount })
    }
    if (viewerId === null || entry.loading || entry.state || entry.busy) return

    const mine = epoch
    write(id, { loading: true })
    void api
      .getFollowState(id)
      .then((answer) => {
        if (mine !== epoch) return
        write(id, { loading: false, state: settle({ following: false }, answer) })
      })
      .catch(() => {
        // The button still works: a click POSTs and the response corrects it.
        if (mine === epoch) write(id, { loading: false })
      })
  }

  const toggle = (id: number, source: string) => {
    const entry = read(id)
    if (viewerId === null || entry.busy || entry.blocked || entry.gone) return

    const previous: FollowState = entry.state ?? {
      following: false,
      followerCount: entry.initialCount,
    }
    const next = optimisticToggle(previous)
    const mine = epoch
    const send = next.following ? api.follow : api.unfollow

    write(id, { state: next, busy: true, notice: undefined })
    void send
      .call(api, id)
      .then((answer) => {
        if (mine !== epoch) return
        write(id, {
          busy: false,
          state: settle(next, answer),
          notice: { source, value: { kind: answer.following ? 'followed' : 'unfollowed' } },
        })
        onChanged?.(id)
      })
      .catch((error: unknown) => {
        if (mine !== epoch) return
        const kind = followFailure(error)
        const waitMs = kind === 'rate-limited' ? followWaitMs(error) : undefined
        write(id, {
          busy: false,
          state: rollback(previous),
          gone: kind === 'gone',
          blocked: waitMs !== undefined,
          notice: { source, value: { kind, waitMs } },
        })
        if (waitMs !== undefined) {
          const timer = setTimeout(() => {
            timers.delete(timer)
            if (mine === epoch) write(id, { blocked: false })
          }, waitMs)
          timers.add(timer)
        }
      })
  }

  return {
    bindViewer,
    load,
    toggle,
    reset,
    getEntry: read,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export type FollowStore = ReturnType<typeof createFollowStore>

export const followStore = createFollowStore({
  api: followApi,
  onChanged: (authorId) => getBlogService().invalidatePublicAuthorProfile(String(authorId)),
})

/**
 * Subscribe a button (or a count) to one author. Binding the viewer here means sign-out and a
 * different account both clear the store; the GET is only sent for a signed-in viewer.
 */
export const useFollowState = (
  authorId: number | undefined,
  { initialCount, store = followStore }: { initialCount?: number; store?: FollowStore } = {},
) => {
  const { user, status } = useAuth()
  const viewerId = status === AuthStatus.AUTHENTICATED && user ? user.id : null
  const entry = useSyncExternalStore(
    store.subscribe,
    () => (authorId === undefined ? EMPTY : store.getEntry(authorId)),
    () => EMPTY,
  )

  useEffect(() => {
    store.bindViewer(viewerId)
    if (authorId !== undefined && viewerId !== null && viewerId !== authorId) {
      store.load(authorId, initialCount)
    }
  }, [store, viewerId, authorId, initialCount])

  const toggle = useCallback(
    (source: string) => {
      if (authorId !== undefined) store.toggle(authorId, source)
    },
    [store, authorId],
  )

  return {
    entry,
    viewerId,
    authLoading: status === AuthStatus.LOADING,
    toggle,
    /** The follower count to show: the store's once a click or GET has settled it. */
    followerCount: entry.state?.followerCount ?? initialCount,
  }
}

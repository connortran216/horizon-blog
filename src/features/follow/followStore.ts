/**
 * One follow state per author, shared by every button that shows it (post header, end-of-post
 * block, author page). `GET /users/{id}/follow` is sent only for a signed-in viewer; a click flips
 * the state at once, sends one POST or DELETE, then takes the server's answer, or restores what
 * the reader saw when the request fails.
 *
 * Page view: a known state is reused by every subscriber for `FOLLOW_STATE_TTL_MS` and refetched
 * by the next one after that, so a revisit sees what other tabs did without a request per button.
 * A failed GET is remembered for the same time. Sign-out (or a different viewer) clears everything,
 * whether or not any follow UI is mounted. The backend's limit is per IP, so a 429 blocks every
 * author, not just the one clicked.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react'

import { getBlogService } from '../../core'
import { AuthStatus } from '../../core/types/auth.types'
import { useAuth } from '../../context/AuthContext'
import { authSessionService } from '../../core/services/auth-session.service'
import { followApi, isFollowableId, type FollowApi } from './follow.api'
import {
  FOLLOW_STATE_TTL_MS,
  followFailure,
  followWaitMs,
  optimisticToggle,
  rollback,
  settle,
} from './follow.logic'
import type { FollowFailureKind, FollowState } from './follow.types'

export type FollowNotice =
  | { kind: 'followed' | 'unfollowed' }
  | { kind: FollowFailureKind; waitMs?: number }

export interface FollowEntry {
  /** Known state, or `undefined` until the GET (or a click) has answered. */
  state?: FollowState
  /** Orders `state` against `initialCount`: the later of the two is the fresher count. */
  stateSeq: number
  /** The author's follower count from another source (the public profile). */
  initialCount?: number
  initialSeq: number
  /** The first GET is in flight and nothing is known yet. */
  loading: boolean
  /** Any GET is in flight. */
  fetching: boolean
  /** When the last GET was attempted (answered or failed), for the page-view window. */
  fetchedAt?: number
  busy: boolean
  /** Counts toggles, so a GET that started before one cannot overwrite it. */
  version: number
  /** The author cannot be followed (gone or forbidden): the button stays disabled. */
  gone: boolean
  /** A 429 wait is running, for every author. */
  blocked: boolean
  /** Which button the notice belongs to, so only that one announces it. */
  notice?: { source: string; value: FollowNotice }
}

const EMPTY: FollowEntry = {
  stateSeq: 0,
  initialSeq: 0,
  loading: false,
  fetching: false,
  busy: false,
  version: 0,
  gone: false,
  blocked: false,
}
const EMPTY_BLOCKED: FollowEntry = { ...EMPTY, blocked: true }

/** The count to show: the fresher of the settled follow state and the profile's number. */
export const followerCountOf = (entry: FollowEntry): number | undefined => {
  const settled = entry.state?.followerCount
  if (settled === undefined) return entry.initialCount
  if (entry.initialCount === undefined) return settled

  return entry.stateSeq >= entry.initialSeq ? settled : entry.initialCount
}

export interface FollowStoreDeps {
  api: Pick<FollowApi, 'getFollowState' | 'follow' | 'unfollow'>
  /** Called after a follow or unfollow settled, so cached public profiles are refetched. */
  onChanged?: (authorId: number) => void
  now?: () => number
}

export const createFollowStore = ({ api, onChanged, now = Date.now }: FollowStoreDeps) => {
  let entries = new Map<number, FollowEntry>()
  let viewerId: number | null = null
  /** Bumped on every reset so an answer to an older viewer is dropped. */
  let epoch = 0
  let seq = 0
  let blocked = false
  let blockTimer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  const emit = () => listeners.forEach((listener) => listener())

  const read = (id: number): FollowEntry => entries.get(id) ?? (blocked ? EMPTY_BLOCKED : EMPTY)

  const write = (id: number, patch: Partial<FollowEntry>) => {
    entries = new Map(entries).set(id, { ...read(id), ...patch })
    emit()
  }

  const setBlocked = (value: boolean) => {
    blocked = value
    const next = new Map<number, FollowEntry>()
    entries.forEach((entry, id) => {
      const rateLimited = entry.notice?.value.kind === 'rate-limited'
      next.set(id, {
        ...entry,
        blocked: value,
        // The message is about the wait, so it goes when the wait does.
        ...(!value && rateLimited ? { notice: undefined } : {}),
      })
    })
    entries = next
    emit()
  }

  const reset = () => {
    epoch += 1
    if (blockTimer !== undefined) clearTimeout(blockTimer)
    blockTimer = undefined
    blocked = false
    entries = new Map()
    emit()
  }

  /** Tell the store who is looking; a different viewer starts from nothing. */
  const bindViewer = (id: number | null) => {
    if (id === viewerId) return
    viewerId = id
    reset()
  }

  const block = (ms: number) => {
    if (blockTimer !== undefined) clearTimeout(blockTimer)
    const mine = epoch
    setBlocked(true)
    blockTimer = setTimeout(() => {
      blockTimer = undefined
      if (mine === epoch) setBlocked(false)
    }, ms)
  }

  const load = (id: number, initialCount?: number) => {
    if (initialCount !== undefined && read(id).initialCount !== initialCount) {
      seq += 1
      write(id, { initialCount, initialSeq: seq })
    }
    const entry = read(id)
    if (viewerId === null || entry.fetching || entry.busy || entry.gone) return
    if (entry.fetchedAt !== undefined && now() - entry.fetchedAt < FOLLOW_STATE_TTL_MS) return

    const mine = epoch
    const version = entry.version
    write(id, { fetching: true, loading: entry.state === undefined })
    void api
      .getFollowState(id)
      .then((answer) => {
        if (mine !== epoch) return
        const current = read(id)
        // A click since the GET started has a newer answer than this one.
        if (current.busy || current.version !== version) {
          write(id, { fetching: false, loading: false })
          return
        }
        seq += 1
        write(id, {
          fetching: false,
          loading: false,
          fetchedAt: now(),
          state: settle({ following: false }, answer),
          stateSeq: seq,
        })
      })
      .catch((error: unknown) => {
        if (mine !== epoch) return
        // The button still works: a click POSTs and the response corrects it.
        const kind = followFailure(error)
        write(id, {
          fetching: false,
          loading: false,
          fetchedAt: now(),
          gone: kind === 'gone' || kind === 'forbidden',
        })
      })
  }

  const toggle = (id: number, source: string) => {
    const entry = read(id)
    if (viewerId === null || entry.busy || entry.loading || entry.blocked || entry.gone) return

    const previous = entry.state
    const next = optimisticToggle(
      previous ?? { following: false, followerCount: followerCountOf(entry) },
    )
    const mine = epoch
    const send = next.following ? api.follow : api.unfollow

    seq += 1
    write(id, {
      state: next,
      stateSeq: seq,
      busy: true,
      version: entry.version + 1,
      notice: undefined,
    })
    void send
      .call(api, id)
      .then((answer) => {
        // The server changed even if this viewer is gone, so cached profiles are stale either way.
        onChanged?.(id)
        if (mine !== epoch) return
        seq += 1
        write(id, {
          busy: false,
          state: settle(next, answer),
          stateSeq: seq,
          fetchedAt: now(),
          notice: { source, value: { kind: answer.following ? 'followed' : 'unfollowed' } },
        })
      })
      .catch((error: unknown) => {
        if (mine !== epoch) return
        const kind = followFailure(error)
        const waitMs = kind === 'rate-limited' ? followWaitMs(error) : undefined
        write(id, {
          busy: false,
          // Unknown stays unknown, and a later mount asks the server again.
          state: previous === undefined ? undefined : rollback(previous),
          ...(previous === undefined ? { fetchedAt: undefined } : {}),
          gone: kind === 'gone' || kind === 'forbidden',
          notice: { source, value: { kind, waitMs } },
        })
        if (waitMs !== undefined) block(waitMs)
      })
  }

  return {
    bindViewer,
    load,
    toggle,
    reset,
    getEntry: read,
    isBoundTo: (id: number | null) => id === viewerId,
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

// Signing out clears every follow state even when no follow button is mounted to notice.
authSessionService.subscribe((event) => {
  if (event.type === 'signed-out') followStore.bindViewer(null)
})

/**
 * Subscribe a button (or a count) to one author. Binding the viewer here means a different
 * account clears the store; the GET is only sent for a signed-in viewer and a followable id.
 * Until the store is bound to this viewer the hook reads an empty entry, so the first render
 * after a viewer switch never shows the previous viewer's state.
 */
export const useFollowState = (
  authorId: number | undefined,
  { initialCount, store = followStore }: { initialCount?: number; store?: FollowStore } = {},
) => {
  const { user, status } = useAuth()
  const viewerId = status === AuthStatus.AUTHENTICATED && user ? user.id : null
  const followable = isFollowableId(authorId)
  const entry = useSyncExternalStore(
    store.subscribe,
    () =>
      followable && authorId !== undefined && store.isBoundTo(viewerId)
        ? store.getEntry(authorId)
        : EMPTY,
    () => EMPTY,
  )

  useEffect(() => {
    store.bindViewer(viewerId)
    if (followable && authorId !== undefined && viewerId !== null && viewerId !== authorId) {
      store.load(authorId, initialCount)
    }
  }, [store, viewerId, authorId, followable, initialCount])

  const toggle = useCallback(
    (source: string) => {
      if (followable && authorId !== undefined) store.toggle(authorId, source)
    },
    [store, authorId, followable],
  )

  return {
    entry,
    viewerId,
    authLoading: status === AuthStatus.LOADING,
    toggle,
    /** The follower count to show: the fresher of the follow state and the profile's number. */
    followerCount: entry.state ? followerCountOf(entry) : initialCount,
  }
}

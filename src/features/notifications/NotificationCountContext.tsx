/**
 * The unread count, one poller per tab.
 *
 * It runs only while the reader is signed in and the tab is visible: the first request on sign-in,
 * then one a minute from the last answer. Hiding the tab aborts the request in flight and stops the
 * timer; coming back polls at once only if a full wait has passed, else after the remainder. A 429
 * waits `max(60 s, Retry-After)`, other failures back off to 10 minutes, and both keep the last
 * count on screen. A 401 stops the poller (the session flow signs the reader out). Marking items
 * read changes the count locally and never asks for it, because the backend's bucket is per user
 * across every tab. Signing out, or a different viewer, zeroes the count and aborts everything.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { useAuth } from '../../context/AuthContext'
import { AuthStatus } from '../../core/types/auth.types'
import {
  afterMarkOne,
  classifyFailure,
  delayOnVisible,
  nextDelay,
  riseAnnouncement,
} from './notificationCount.logic'
import { notificationsService, type NotificationsService } from './notifications.service'

export interface NotificationCountValue {
  count: number
  /** Filled only when a poll raised the count; empty otherwise. */
  announcement: string
  /** An item was opened: `unreadGroups` unread groups became read. */
  markedOne: (unreadGroups?: number) => void
  markedAll: () => void
}

const NONE: NotificationCountValue = {
  count: 0,
  announcement: '',
  markedOne: () => undefined,
  markedAll: () => undefined,
}

const NotificationCountContext = createContext<NotificationCountValue>(NONE)

export const useNotificationCount = (): NotificationCountValue =>
  useContext(NotificationCountContext)

const isAbort = (signal: AbortSignal): boolean => signal.aborted

export function NotificationCountProvider({
  children,
  service = notificationsService,
  now = Date.now,
}: {
  children: ReactNode
  service?: Pick<NotificationsService, 'getUnreadCount'>
  now?: () => number
}) {
  const { status, user } = useAuth()
  const viewerId = status === AuthStatus.AUTHENTICATED && user ? user.id : null
  /*
   * The count belongs to the viewer who was asked. A different viewer (or a signed-out one) reads 0
   * from the first render, before the effect below has restarted, so one account's number is never
   * drawn for another.
   */
  const [state, setState] = useState<{
    viewerId: number | null
    count: number
    announcement: string
  }>({ viewerId: null, count: 0, announcement: '' })
  const mine = state.viewerId === viewerId
  const count = mine ? state.count : 0
  const announcement = mine ? state.announcement : ''
  /** What the badge shows now (polls and local marks), so a rise is judged against it. */
  const shown = useRef<number | undefined>(undefined)

  useEffect(() => {
    shown.current = undefined
    setState({ viewerId, count: 0, announcement: '' })
    if (viewerId === null) return undefined

    let timer: ReturnType<typeof setTimeout> | undefined
    let current: AbortController | undefined
    let lastAnswerAt: number | undefined
    let failures = 0
    let wait = nextDelay({ outcome: 'ok', failures: 0 })
    let stopped = false

    const visible = () => document.visibilityState === 'visible'
    const schedule = (ms: number) => {
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
      if (ms <= 0) {
        void poll()
        return
      }
      timer = setTimeout(() => void poll(), ms)
    }

    const poll = async () => {
      timer = undefined
      if (stopped || !visible() || current !== undefined) return
      const controller = new AbortController()
      current = controller
      try {
        const next = await service.getUnreadCount({ signal: controller.signal })
        if (isAbort(controller.signal)) return
        failures = 0
        wait = nextDelay({ outcome: 'ok', failures })
        const spoken = riseAnnouncement(shown.current, next)
        shown.current = next
        setState({ viewerId, count: next, announcement: spoken })
      } catch (error) {
        if (isAbort(controller.signal)) return
        const failure = classifyFailure(error)
        if (failure.outcome === 'signed-out') {
          stopped = true
          return
        }
        failures += 1
        wait = nextDelay({
          outcome: failure.outcome,
          retryAfterMs: failure.retryAfterMs,
          failures,
        })
      } finally {
        if (current === controller) current = undefined
      }
      lastAnswerAt = now()
      if (!stopped && visible()) schedule(wait)
    }

    const onVisibility = () => {
      if (stopped) return
      if (visible()) {
        if (current === undefined) schedule(delayOnVisible(lastAnswerAt, now(), wait))

        return
      }
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
      current?.abort()
      current = undefined
    }

    document.addEventListener('visibilitychange', onVisibility)
    if (visible()) void poll()

    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (timer !== undefined) clearTimeout(timer)
      current?.abort()
    }
  }, [viewerId, service, now])

  const markedOne = useCallback(
    (unreadGroups = 1) => {
      const next = afterMarkOne(shown.current ?? 0, unreadGroups)
      shown.current = next
      setState({ viewerId, count: next, announcement: '' })
    },
    [viewerId],
  )
  const markedAll = useCallback(() => {
    shown.current = 0
    setState({ viewerId, count: 0, announcement: '' })
  }, [viewerId])
  const value = useMemo(
    () => ({ count, announcement, markedOne, markedAll }),
    [count, announcement, markedOne, markedAll],
  )

  return (
    <NotificationCountContext.Provider value={value}>{children}</NotificationCountContext.Provider>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'

import { useAuth } from '../../context/AuthContext'
import { ApiError } from '../../core/services/api.service'
import { AuthStatus } from '../../core/types/auth.types'
import { useNotificationCount } from './NotificationCountContext'
import { dedupeDisplayGroups, unreadMemberIds } from './notifications.logic'
import {
  NOTIFICATIONS_PAGE_SIZE,
  notificationsFailure,
  markedText,
  type NotificationsFailure,
} from './notifications.page.logic'
import { notificationsService, type NotificationsService } from './notifications.service'
import type { NotificationItem } from './notifications.types'

type Service = Pick<NotificationsService, 'list' | 'markRead' | 'markAllRead'>

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

/** The page's data: first page, older pages by cursor, mark one, mark all. */
export const useNotificationsPage = ({
  service = notificationsService,
}: { service?: Service } = {}) => {
  const { status, user } = useAuth()
  const viewerId = status === AuthStatus.AUTHENTICATED && user ? user.id : null
  const { count, markedOne, markedAll } = useNotificationCount()

  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<NotificationsFailure | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [nextBefore, setNextBefore] = useState<number | undefined>()
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFailure, setMoreFailure] = useState<NotificationsFailure | null>(null)
  const [focusId, setFocusId] = useState<number | undefined>()
  const [markingAll, setMarkingAll] = useState(false)
  const [markAllFailed, setMarkAllFailed] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [attempt, setAttempt] = useState(0)
  /** The newest group id the first page showed, including kinds this client skips. */
  const [highWater, setHighWater] = useState(0)
  const [moreWaiting, setMoreWaiting] = useState(false)
  /** The viewer the state above belongs to; a different viewer reads nothing of it. */
  const [owner, setOwner] = useState(viewerId)

  const itemsRef = useRef<NotificationItem[]>([])
  itemsRef.current = items
  /** Bumped by every reset and unmount, so an answer to an older request is dropped. */
  const epoch = useRef(0)
  const moreController = useRef<AbortController | undefined>(undefined)
  const moreTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const mine = ++epoch.current
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    setOwner(viewerId)
    setItems([])
    setHasMore(false)
    setNextBefore(undefined)
    setFailure(null)
    setMoreFailure(null)
    setWaiting(false)
    setAnnouncement('')
    setMarkAllFailed(false)
    setLoadingMore(false)
    setMarkingAll(false)
    setFocusId(undefined)
    setHighWater(0)
    setMoreWaiting(false)
    if (viewerId === null) {
      setLoading(false)
      return undefined
    }
    setLoading(true)
    service
      .list({ limit: NOTIFICATIONS_PAGE_SIZE, signal: controller.signal })
      .then((page) => {
        if (mine !== epoch.current) return
        setItems(dedupeDisplayGroups(page.items))
        setHighWater(page.maxId)
        setHasMore(page.hasMore)
        setNextBefore(page.nextBefore)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (mine !== epoch.current || isAbort(error)) return
        const next = notificationsFailure(error)
        setFailure(next)
        setLoading(false)
        if (next.kind === 'rate-limited') {
          setWaiting(true)
          timer = setTimeout(() => {
            if (mine === epoch.current) setWaiting(false)
          }, next.waitMs)
        }
      })

    return () => {
      epoch.current += 1
      controller.abort()
      moreController.current?.abort()
      if (timer !== undefined) clearTimeout(timer)
      if (moreTimer.current !== undefined) clearTimeout(moreTimer.current)
    }
  }, [viewerId, service, attempt])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  const showOlder = useCallback(() => {
    if (!hasMore || nextBefore === undefined || loadingMore || moreWaiting) return
    const mine = epoch.current
    const controller = new AbortController()
    moreController.current = controller
    setLoadingMore(true)
    setMoreFailure(null)
    service
      .list({ limit: NOTIFICATIONS_PAGE_SIZE, before: nextBefore, signal: controller.signal })
      .then((page) => {
        if (mine !== epoch.current) return
        const known = new Set(itemsRef.current.flatMap((item) => item.memberIds))
        const fresh = page.items.filter((item) => !known.has(item.id))
        const shown = new Set(itemsRef.current.map((item) => item.id))
        const merged = dedupeDisplayGroups([...itemsRef.current, ...fresh])
        setItems(merged)
        // A new page can merge wholly into rows already shown; then there is no new row to focus.
        setFocusId(merged.find((item) => !shown.has(item.id))?.id)
        setHasMore(page.hasMore)
        setNextBefore(page.nextBefore)
        setLoadingMore(false)
      })
      .catch((error: unknown) => {
        if (mine !== epoch.current || isAbort(error)) return
        const next = notificationsFailure(error)
        setMoreFailure(next)
        setLoadingMore(false)
        if (next.kind === 'rate-limited') {
          setMoreWaiting(true)
          moreTimer.current = setTimeout(() => {
            if (mine === epoch.current) setMoreWaiting(false)
          }, next.waitMs)
        }
      })
  }, [hasMore, nextBefore, loadingMore, moreWaiting, service])

  /** An unread item is opened: marked read here at once, the POSTs are not awaited. */
  const open = useCallback(
    (item: NotificationItem) => {
      const ids = unreadMemberIds(item)
      if (ids.length === 0) return
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, read: true, unreadIds: [] } : entry,
        ),
      )
      markedOne(ids.length)
      for (const id of ids) {
        void service.markRead(id).catch((error: unknown) => {
          // Already gone is fine; anything else is corrected by the next count.
          if (error instanceof ApiError && error.status === 404) return
          console.error('Could not mark the notification as read', error)
        })
      }
    },
    [markedOne, service],
  )

  /** Never unbounded: the newest id seen on the page, or the first response's high-water mark. */
  const bound = Math.max(
    highWater,
    items.reduce((max, item) => Math.max(max, item.id), 0),
  )

  /** Resolves `true` when everything up to the bound was marked, so the view can place focus. */
  const markAll = useCallback(async (): Promise<boolean> => {
    if (markingAll || bound <= 0) return false
    const mine = epoch.current
    setMarkingAll(true)
    setMarkAllFailed(false)
    // Emptied first, so the same message is announced again by a second Mark all.
    setAnnouncement('')
    try {
      const marked = await service.markAllRead(bound)
      if (mine !== epoch.current) return false
      const unread = itemsRef.current.filter((item) => !item.read).length
      setItems((current) => current.map((item) => ({ ...item, read: true, unreadIds: [] })))
      markedAll()
      setAnnouncement(markedText(marked ?? unread))
      setMarkingAll(false)

      return true
    } catch (error) {
      if (mine !== epoch.current) return false
      console.error('Could not mark notifications as read', error)
      setMarkAllFailed(true)
      setMarkingAll(false)

      return false
    }
  }, [markingAll, bound, markedAll, service])

  // Until the effect has reset for a different viewer, nothing of the previous one is returned.
  const stale = owner !== viewerId
  const none = (value: boolean) => (stale ? false : value)

  return {
    items: stale ? [] : items,
    loading: stale ? viewerId !== null : loading,
    failure: stale ? null : failure,
    waiting: none(waiting),
    retry,
    hasMore: none(hasMore),
    loadingMore: none(loadingMore),
    moreFailure: stale ? null : moreFailure,
    showOlder,
    focusId: stale ? undefined : focusId,
    open,
    markAll,
    markingAll: none(markingAll),
    markAllFailed: none(markAllFailed),
    announcement: stale ? '' : announcement,
    moreWaiting: none(moreWaiting),
    canMarkAll: !stale && bound > 0 && (items.some((item) => !item.read) || count > 0),
  }
}

/**
 * The feed tab of a page, held in `?feed=`.
 *
 * Reads the tab through `readFeed` and writes the cleanup with `replace` before any list asks for
 * anything: an invalid or empty value, a guest's value, and (on /blog) the filters a personal tab
 * does not take. Choosing a tab is a push, so Back returns to the previous tab; moving between tabs
 * with the arrow keys is a replace, so one pass along the row is one history entry.
 *
 * A session that ends while a personal tab is open (a 401) is latched with the place the reader
 * was (`sessionEnded.from`): the auth context goes to guest right after, and without the latch the
 * guest rule would strip `feed` and swap the list for Latest under the sign-in prompt. The latch
 * lasts for that history entry and ends when the reader signs in again.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { AuthStatus } from '../../core/types/auth.types'
import { readFeed, withoutKeys, writeFeed, type AuthSettled, type FeedTab } from './feedQuery.logic'

export type FeedSelectMode = 'push' | 'replace'

export const useFeedTab = ({ blogFilters = false }: { blogFilters?: boolean } = {}) => {
  const { status, user } = useAuth()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [latch, setLatch] = useState<{ from: string; key: string } | null>(null)
  const previousStatus = useRef(status)

  const sessionEnded = latch && latch.key === location.key ? latch : null

  /* The render in which the session has just gone from signed in to guest (a failed refresh). */
  const justEnded =
    previousStatus.current === AuthStatus.AUTHENTICATED && status === AuthStatus.UNAUTHENTICATED
  const latchNow = justEnded && readFeed(searchParams, { auth: 'signed-in' }).feed !== 'latest'

  useEffect(() => {
    if (
      status === AuthStatus.AUTHENTICATED &&
      previousStatus.current !== AuthStatus.AUTHENTICATED
    ) {
      setLatch(null)
    }
    if (latchNow) {
      setLatch({ from: `${location.pathname}${location.search}`, key: location.key })
    }
    previousStatus.current = status
  }, [status, latchNow, location.pathname, location.search, location.key])

  const auth: AuthSettled =
    sessionEnded || latchNow
      ? 'signed-in'
      : status === AuthStatus.AUTHENTICATED
        ? 'signed-in'
        : status === AuthStatus.LOADING
          ? 'loading'
          : 'guest'

  const read = useMemo(
    () => readFeed(searchParams, { auth, blogFilters }),
    [searchParams, auth, blogFilters],
  )
  const stripText = read.strip.join(',')
  const stripping = stripText !== ''

  useEffect(() => {
    if (!stripping) return
    setSearchParams(withoutKeys(searchParams, stripText.split(',')), { replace: true })
  }, [stripping, stripText, searchParams, setSearchParams])

  const select = useCallback(
    (tab: FeedTab, mode: FeedSelectMode = 'push') =>
      setSearchParams(writeFeed(searchParams, tab), { replace: mode === 'replace' }),
    [searchParams, setSearchParams],
  )
  const clearPage = useCallback(
    () => setSearchParams(withoutKeys(searchParams, ['page']), { replace: true }),
    [searchParams, setSearchParams],
  )
  /** The session ended on a personal tab: keep the tab and remember where to return after sign-in. */
  const endSession = useCallback(
    () =>
      setLatch((current) =>
        current && current.key === location.key
          ? current
          : { from: `${location.pathname}${location.search}`, key: location.key },
      ),
    [location.key, location.pathname, location.search],
  )

  return {
    feed: read.feed,
    /** Tabs are for signed-in readers only; guests and the loading state see none. */
    showTabs: status === AuthStatus.AUTHENTICATED,
    /** Who is signed in, for keying the list. */
    viewerId: user?.id ?? null,
    /** A personal list may ask: the reader is signed in and the URL is clean. */
    personalReady: status === AuthStatus.AUTHENTICATED && !stripping,
    /** Latest may ask: it is the tab and no stray `feed` is waiting to be removed. */
    latestReady: read.feed === 'latest' && !stripping,
    /** Set while the session has ended on a personal tab: `from` is where "Sign in" returns to. */
    sessionEnded: read.feed !== 'latest' && sessionEnded ? { from: sessionEnded.from } : null,
    select,
    clearPage,
    endSession,
  }
}

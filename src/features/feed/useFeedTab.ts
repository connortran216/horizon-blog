/**
 * The feed tab of a page, held in `?feed=`.
 *
 * Reads the tab through `readFeed` and writes the cleanup with `replace` before any list asks for
 * anything: an invalid or empty value, a guest's value, and (on /blog) the filters a personal tab
 * does not take. Choosing a tab is a push, so Back returns to the previous tab.
 */

import { useCallback, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { AuthStatus } from '../../core/types/auth.types'
import { readFeed, withoutKeys, writeFeed, type AuthSettled, type FeedTab } from './feedQuery.logic'

export const useFeedTab = ({ blogFilters = false }: { blogFilters?: boolean } = {}) => {
  const { status } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const auth: AuthSettled =
    status === AuthStatus.AUTHENTICATED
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
    (tab: FeedTab) => setSearchParams(writeFeed(searchParams, tab)),
    [searchParams, setSearchParams],
  )
  const dropToLatest = useCallback(
    () => setSearchParams(writeFeed(searchParams, 'latest'), { replace: true }),
    [searchParams, setSearchParams],
  )
  const clearPage = useCallback(
    () => setSearchParams(withoutKeys(searchParams, ['page']), { replace: true }),
    [searchParams, setSearchParams],
  )

  return {
    feed: read.feed,
    /** Tabs are for signed-in readers only; guests and the loading state see none. */
    showTabs: auth === 'signed-in',
    /** A personal list may ask: the reader is signed in and the URL is clean. */
    personalReady: auth === 'signed-in' && !stripping,
    /** Latest may ask: it is the tab and no stray `feed` is waiting to be removed. */
    latestReady: read.feed === 'latest' && !stripping,
    select,
    dropToLatest,
    clearPage,
  }
}

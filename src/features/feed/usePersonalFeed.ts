/**
 * One personal list (For you or Following) as a hook.
 *
 * One request per tab, page, limit or language-order change: every run of the effect aborts the
 * previous request, and a request counter makes sure only the newest answer lands, so a slow answer
 * for a tab the reader has left is never shown. An aborted request is not an error. Nothing is
 * asked while `enabled` is false (the session is still being restored, a stray query is being
 * stripped, or the reader is on Latest). The answer is stored with the key it was asked for, so
 * `loading` is true from the moment the key changes until its own answer arrives.
 *
 * A 401 is reported through `onSignedOut` (the page falls back to Latest); a 429 carries the wait
 * the backend asked for; everything else is a plain failure with a retry.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import { ApiError } from '../../core/services/api.service'
import { useLanguageOrderPageReset } from '../blog/useLanguageOrderPageReset'
import { getFeedService } from './feed.service'
import type { FeedErrorKind, FeedKind, FeedPage } from './feed.types'

interface FeedFailure {
  kind: FeedErrorKind
  retryAfterMs?: number
}

interface Settled {
  key: string
  page: FeedPage | null
  failure: FeedFailure | null
}

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

const failureOf = (error: unknown): FeedFailure => {
  if (error instanceof ApiError && error.status === 401) return { kind: 'signed-out' }
  if (error instanceof ApiError && error.status === 429) {
    return { kind: 'rate-limited', retryAfterMs: error.retryAfterMs }
  }
  return { kind: 'error' }
}

export interface UsePersonalFeedOptions {
  /** The personal tab, or null on Latest (nothing is requested). */
  feed: FeedKind | null
  page: number
  limit: number
  enabled: boolean
  /** Moves the URL to page 1; called when the language order changes on a later page. */
  onResetPage?: () => void
  /** The session ended (401): the caller drops back to Latest. */
  onSignedOut?: () => void
}

export const usePersonalFeed = ({
  feed,
  page,
  limit,
  enabled,
  onResetPage,
  onSignedOut,
}: UsePersonalFeedOptions) => {
  const { priority } = useLanguagePriority()
  const [settled, setSettled] = useState<Settled | null>(null)
  const [attempt, setAttempt] = useState(0)
  const latest = useRef(0)
  const signedOut = useRef(onSignedOut)
  signedOut.current = onSignedOut

  /* On Latest (no feed) this hook writes nothing: the archive owns its own page reset. */
  const resetting = useLanguageOrderPageReset(priority, page, () => {
    if (feed) onResetPage?.()
  })
  const key = `${feed}|${page}|${limit}|${priority}|${attempt}`

  useEffect(() => {
    if (!feed || !enabled || resetting) return undefined

    const id = ++latest.current
    const controller = new AbortController()
    const current = () => id === latest.current && !controller.signal.aborted

    getFeedService()
      .getFeed(feed, { page, limit, languagePriority: priority, signal: controller.signal })
      .then((result) => {
        if (current()) setSettled({ key, page: result, failure: null })
      })
      .catch((error: unknown) => {
        if (!current() || isAbort(error)) return
        const failure = failureOf(error)
        if (failure.kind === 'signed-out') {
          signedOut.current?.()
          return
        }
        if (failure.kind === 'error') console.error('Failed to load the feed:', error)
        setSettled({ key, page: null, failure })
      })

    return () => {
      controller.abort()
      latest.current += 1
    }
  }, [feed, enabled, resetting, page, limit, priority, key])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  const answered = feed !== null && settled?.key === key ? settled : null

  return {
    loading: feed !== null && answered === null,
    data: answered?.page ?? null,
    error: answered?.failure ?? null,
    /** Ask again for the same tab and page (Try again, or after the reading preferences were saved). */
    retry,
    refetch: retry,
  }
}

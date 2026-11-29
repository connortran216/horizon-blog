/**
 * The navbar search's request discipline, in one place.
 *
 * One request per settled query: the text must be long enough, then quiet for the debounce. The
 * debounce starts at `SEARCH_DEBOUNCE_MS`, grows by `SEARCH_DEBOUNCE_STEP_MS` (up to
 * `SEARCH_DEBOUNCE_MAX_MS`) each time a request is aborted by a newer keystroke, and resets once an
 * answer settles: aborted requests still cost the backend's rate limit.
 * At most one request is ever in flight, because each effect run aborts the previous one (when the
 * text changes, drops below the minimum, the language order changes, or the panel unmounts) and a
 * request counter makes sure only the newest answer is applied. An aborted request is not an error
 * and is never logged. Nothing retries by itself: a 429 or a failure waits for the reader to type
 * again or press "Try again" (`retry`).
 *
 * The answer is stored with the key it was asked for. A stale answer is kept for display while the
 * next one loads (dimmed by the panel), but an error or "nothing found" is only ever shown for the
 * query that produced it.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import {
  SEARCH_DEBOUNCE_MAX_MS,
  SEARCH_DEBOUNCE_MS,
  SEARCH_DEBOUNCE_STEP_MS,
  searchQuery,
} from './search.logic'
import { getSearchService } from './search.service'
import type { SiteSearchResult } from './search.types'

interface Settled {
  key: string
  q: string
  result: SiteSearchResult | null
  error: unknown
}

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

export const useSiteSearch = () => {
  const { priority } = useLanguagePriority()
  const [input, setInput] = useState('')
  const [settled, setSettled] = useState<Settled | null>(null)
  const [retries, setRetries] = useState(0)
  const retryNow = useRef(false)
  const latest = useRef(0)
  const debounceMs = useRef(SEARCH_DEBOUNCE_MS)
  const inFlight = useRef(false)

  const { q, requestable } = searchQuery(input)
  const key = `${q}\n${priority}\n${retries}`

  useEffect(() => {
    if (!requestable) {
      setSettled(null)
      return undefined
    }

    const id = ++latest.current
    const controller = new AbortController()
    const delay = retryNow.current ? 0 : debounceMs.current
    retryNow.current = false

    const timer = setTimeout(() => {
      inFlight.current = true
      const current = () => id === latest.current && !controller.signal.aborted
      getSearchService()
        .search(q, { languagePriority: priority, signal: controller.signal })
        .then((result) => {
          if (!current()) return
          inFlight.current = false
          debounceMs.current = SEARCH_DEBOUNCE_MS
          setSettled({ key, q, result, error: null })
        })
        .catch((error: unknown) => {
          if (!current() || isAbort(error)) return
          inFlight.current = false
          debounceMs.current = SEARCH_DEBOUNCE_MS
          setSettled({ key, q, result: null, error })
        })
    }, delay)

    return () => {
      clearTimeout(timer)
      if (inFlight.current) {
        inFlight.current = false
        debounceMs.current = Math.min(
          SEARCH_DEBOUNCE_MAX_MS,
          debounceMs.current + SEARCH_DEBOUNCE_STEP_MS,
        )
      }
      controller.abort()
      latest.current += 1
    }
  }, [q, requestable, priority, retries, key])

  const retry = useCallback(() => {
    retryNow.current = true
    setRetries((count) => count + 1)
  }, [])

  const settledNow = requestable && settled?.key === key ? settled : null

  return {
    input,
    setInput,
    /** The query the shown result or error belongs to: what "See all" and the empty line must name. */
    answeredQuery: settled?.q ?? '',
    loading: requestable && settledNow === null,
    result: requestable ? (settled?.result ?? null) : null,
    error: settledNow?.error ?? null,
    retry,
  }
}

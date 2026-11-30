/**
 * The import page's state: which tab, what was typed or chosen, the ownership confirmation, and
 * the one request an import is.
 *
 * `submit()` is the only way a request leaves, whichever control called it (the button, Enter in a
 * field), and it refuses on its own to send while an import is running or a 429/503 wait is
 * running, so a disabled-looking control is never the only guard. An import is never retried:
 * it creates a draft and spends one rate-limit token, so a lost answer is the writer's call.
 *
 * State belongs to one viewer: it is stored with that key, so another viewer starts from an empty
 * form and answers that arrive after the switch are dropped. The request is aborted, and the
 * timers cleared, on "Stop waiting", on a viewer change and on unmount.
 *
 * On 201 the page navigates to the editor on the new draft with `{ authorizedEdit, importReport }`
 * and without the post, so the editor loads the saved draft itself like any other draft.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { originalSourceFrom } from '../../core/utils/original-source.mjs'
import { importFromMarkdown, importFromUrl } from './import.api'
import {
  ABORTED_TEXT,
  FILE_REQUIRED_TEXT,
  IMPORT_STAGE_TEXT,
  OWNERSHIP_REQUIRED_TEXT,
  URL_INVALID_TEXT,
  hostOfAddress,
  importFailure,
  importWaitStage,
  toImportReport,
  validateImportUrl,
  validateMarkdownFile,
  validateOriginalUrl,
  type FieldError,
  type ImportFailure,
  type ImportWaitStage,
} from './import.logic'
import type { ApiImportResult } from './import.types'

export type ImportTab = 'link' | 'file'
export type ImportPhase = 'idle' | 'waiting' | 'aborted' | 'error'

export interface ImportApi {
  importFromUrl: typeof importFromUrl
  importFromMarkdown: typeof importFromMarkdown
}

const defaultApi: ImportApi = { importFromUrl, importFromMarkdown }

interface View {
  key: string
  tab: ImportTab
  url: string
  file: File | null
  originalUrl: string
  owned: boolean
  phase: ImportPhase
  failure?: ImportFailure
  /** The server's sentence for a 400/413/415, shown under the field of the tab it came from. */
  serverFieldError?: string
  /** The writer pressed Import while it was not ready: show what is missing. */
  attempted: boolean
  startedAt: number
  /** Refreshed every second while an import or a wait is running. */
  now: number
  /** End of the 429/503 wait; 0 when there is none. */
  waitUntil: number
}

const emptyView = (key: string): View => ({
  key,
  tab: 'link',
  url: '',
  file: null,
  originalUrl: '',
  owned: false,
  phase: 'idle',
  attempted: false,
  startedAt: 0,
  now: 0,
  waitUntil: 0,
})

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

const waitKind = (failure: ImportFailure | undefined): boolean =>
  failure?.kind === 'rate-limited' || failure?.kind === 'busy'

export interface ImportErrors {
  url: FieldError
  file: FieldError
  originalUrl: FieldError
  owned: FieldError
}

/** What the open tab has typed or chosen, judged by the client's rules (nothing shown yet). */
const judge = (view: View): ImportErrors => ({
  url: view.url.trim().length === 0 ? null : validateImportUrl(view.url),
  file: view.file ? validateMarkdownFile(view.file) : null,
  originalUrl: validateOriginalUrl(view.originalUrl),
  owned: null,
})

const isReady = (view: View): boolean => {
  const errors = judge(view)
  if (!view.owned) return false
  if (view.tab === 'link') return view.url.trim().length > 0 && errors.url === null

  return view.file !== null && errors.file === null && errors.originalUrl === null
}

export const useImportPost = ({ api = defaultApi }: { api?: ImportApi } = {}) => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const key = String(user?.id ?? 'guest')
  const [stored, setStored] = useState<View | null>(null)
  const view = stored?.key === key ? stored : emptyView(key)

  const epoch = useRef(0)
  const inFlight = useRef(false)
  const blockedUntil = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const ticker = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const latest = useRef({ view, key, api, navigate })
  latest.current = { view, key, api, navigate }

  const patch = useCallback((forKey: string, change: Partial<View>) => {
    setStored((previous) => ({
      ...(previous?.key === forKey ? previous : emptyView(forKey)),
      ...change,
    }))
  }, [])

  const stopTicker = useCallback(() => {
    if (ticker.current !== undefined) clearInterval(ticker.current)
    ticker.current = undefined
  }, [])

  /** One tick a second while an import or a wait runs; it ends itself when neither does. */
  const startTicker = useCallback(
    (forKey: string) => {
      stopTicker()
      ticker.current = setInterval(() => {
        const now = Date.now()
        if (inFlight.current) {
          patch(forKey, { now })

          return
        }
        if (now >= blockedUntil.current) {
          stopTicker()
          blockedUntil.current = 0
          // Only the wait's own message goes with the wait; a newer error stays.
          setStored((previous) =>
            previous?.key === forKey
              ? {
                  ...previous,
                  now,
                  waitUntil: 0,
                  ...(waitKind(previous.failure)
                    ? { failure: undefined, phase: 'idle' as const }
                    : {}),
                }
              : previous,
          )

          return
        }
        patch(forKey, { now })
      }, 1000)
    },
    [patch, stopTicker],
  )

  // A different viewer starts from nothing; leaving aborts and clears every timer.
  useEffect(
    () => () => {
      epoch.current += 1
      inFlight.current = false
      blockedUntil.current = 0
      controller.current?.abort()
      controller.current = null
      stopTicker()
    },
    [key, stopTicker],
  )

  const submit = useCallback(() => {
    if (inFlight.current || Date.now() < blockedUntil.current) return

    const { view: current, key: forKey } = latest.current
    if (!isReady(current)) {
      patch(forKey, { attempted: true })

      return
    }

    const mine = epoch.current
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    inFlight.current = true
    const startedAt = Date.now()
    patch(forKey, {
      phase: 'waiting',
      failure: undefined,
      serverFieldError: undefined,
      startedAt,
      now: startedAt,
      waitUntil: 0,
    })
    startTicker(forKey)

    const isLink = current.tab === 'link'
    const request: Promise<ApiImportResult> = isLink
      ? latest.current.api.importFromUrl(current.url, { signal: abort.signal })
      : latest.current.api.importFromMarkdown(current.file as File, current.originalUrl, {
          signal: abort.signal,
        })

    request
      .then((result) => {
        if (mine !== epoch.current || abort.signal.aborted) return
        inFlight.current = false
        stopTicker()
        const sourceLabel = isLink
          ? (originalSourceFrom(result.post.original_url)?.host ?? hostOfAddress(current.url))
          : (current.file as File).name
        latest.current.navigate(`/blog-editor?id=${result.post.id}`, {
          state: { authorizedEdit: true, importReport: toImportReport(result, sourceLabel) },
        })
      })
      .catch((error: unknown) => {
        if (mine !== epoch.current || abort.signal.aborted || isAbort(error)) return
        inFlight.current = false
        stopTicker()
        const failure = importFailure(error, isLink ? 'link' : 'file')
        if (failure.kind === 'unauthorized') {
          // The session flow signs the writer out; the route's guard takes over from there.
          patch(forKey, { phase: 'idle', failure: undefined })

          return
        }
        const change: Partial<View> = { phase: 'error', failure }
        if (failure.kind === 'field') change.serverFieldError = failure.message
        if (failure.waitMs !== undefined) {
          const until = Date.now() + failure.waitMs
          blockedUntil.current = until
          change.waitUntil = until
          change.now = Date.now()
        }
        patch(forKey, change)
        if (failure.waitMs !== undefined) startTicker(forKey)
      })
  }, [patch, startTicker, stopTicker])

  /** Stop waiting: the request is abandoned locally; the draft may still have been created. */
  const stop = useCallback(() => {
    if (!inFlight.current) return
    epoch.current += 1
    inFlight.current = false
    controller.current?.abort()
    controller.current = null
    if (Date.now() >= blockedUntil.current) stopTicker()
    patch(latest.current.key, { phase: 'aborted', failure: undefined })
  }, [patch, stopTicker])

  /** An edit clears what the last answer said about the field. */
  const edit = useCallback(
    (change: Partial<View>, clearsServerError = true) => {
      const { view: current, key: forKey } = latest.current
      patch(forKey, {
        ...change,
        ...(clearsServerError ? { serverFieldError: undefined } : {}),
        ...(current.phase === 'aborted' || (current.phase === 'error' && !waitKind(current.failure))
          ? { phase: 'idle' as const, failure: undefined }
          : {}),
      })
    },
    [patch],
  )

  const waiting = view.phase === 'waiting'
  const waitMs = Math.max(0, view.waitUntil - view.now)
  const errors = judge(view)
  const stage: ImportWaitStage = importWaitStage(Math.max(0, view.now - view.startedAt))

  return {
    tab: view.tab,
    url: view.url,
    file: view.file,
    originalUrl: view.originalUrl,
    owned: view.owned,
    phase: view.phase,
    /** The failure to show, apart from a field's own error. */
    failure: view.failure && view.failure.kind !== 'field' ? view.failure : undefined,
    waiting,
    /** A 429 or busy wait is running. */
    inWait: view.waitUntil > view.now && waitKind(view.failure),
    waitMs,
    stage,
    stageText: IMPORT_STAGE_TEXT[stage],
    aborted: view.phase === 'aborted',
    abortedText: ABORTED_TEXT,
    ready: isReady(view),
    /** The viewer this state belongs to, so a control can start over when it changes. */
    viewerKey: key,
    errors: {
      url:
        view.tab === 'link'
          ? (view.serverFieldError ??
            (view.url.trim().length > 0
              ? validateImportUrl(view.url)
              : view.attempted
                ? URL_INVALID_TEXT
                : null))
          : null,
      file:
        view.tab === 'file'
          ? (view.serverFieldError ??
            (view.file ? errors.file : view.attempted ? FILE_REQUIRED_TEXT : null))
          : null,
      originalUrl: view.tab === 'file' ? errors.originalUrl : null,
      owned: view.attempted && !view.owned ? OWNERSHIP_REQUIRED_TEXT : null,
    } satisfies ImportErrors,
    setTab: (tab: ImportTab) => {
      if (inFlight.current) return
      edit({ tab, attempted: false })
    },
    setUrl: (url: string) => edit({ url }),
    setFile: (file: File | null) => edit({ file }),
    setOriginalUrl: (originalUrl: string) => edit({ originalUrl }),
    setOwned: (owned: boolean) => edit({ owned }, false),
    submit,
    stop,
  }
}

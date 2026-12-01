/**
 * AI suggestions for a draft: one explicit request, then tag-by-tag and description changes the
 * writer chooses. Nothing is sent on mount, focus, typing or publish: `ask()` is the only way a
 * request leaves, and it sends nothing but the post id (the server reads the saved post).
 *
 * Accepting is saving: each Add or Undo saves the draft once, reloads the post and hands the
 * reloaded record to `onSaved`, so Publish, Schedule and Back to editor all see the same saved
 * state. One save at a time; a failed save changes nothing and says so. If the reload fails after
 * a good save, a local merge of the Markdown and tag names stands in and the writer is told to
 * reload the page.
 *
 * State belongs to one viewer and one post: it is stored with that key, so switching either shows
 * nothing of the other and answers that arrive after the switch are dropped. A request in flight
 * is aborted on a new `ask()`, a key change and unmount; the 429 wait is a timer that is cleared
 * on the same occasions, and `ask()` itself refuses to send during the wait, whichever control
 * called it. A 503 without `Retry-After` means the feature is switched off: it latches for the
 * page visit, with no message beyond one plain line. A 503 with `Retry-After` is busy and is
 * waited out like a 429, keeping the control.
 *
 * Every save also sets `guard.saving` for the page (and releases it on every exit), and the
 * refs behind the accept functions are updated at once when a save lands, so a second click
 * before the next render builds on the first change.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '../../../context/AuthContext'
import { ApiError } from '../../../core/services/api.service'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import { coverRateLimitText, coverWaitMs } from '../coverPicker.logic'
import { getEditorPostService } from '../editor-post.service'
import { requestSuggestions } from './suggestions.api'
import {
  groupSuggestedTags,
  inertDescription,
  insertDescription,
  FORBIDDEN_TEXT,
  SAVE_FAILED_TEXT,
  suggestionsErrorState,
  UNDO_FAILED_TEXT,
  withSuggestedTag,
  withoutSuggestedTag,
} from './suggestions.logic'
import type { ApiSuggestions, SuggestionsErrorState } from './suggestions.types'

export type SuggestionsPhase = 'idle' | 'loading' | 'results' | 'error'

interface View {
  key: string
  phase: SuggestionsPhase
  result?: ApiSuggestions
  /** Counts answers, so the panel can move focus to each new result once. */
  answers: number
  error?: SuggestionsErrorState
  unavailable: boolean
  /** A 429 or busy wait on the request is running. */
  waiting: boolean
  addedTags: string[]
  /** The accepted description: the Markdown before and after, and the sentence inserted. */
  description?: { previous: string; next: string; text: string }
  savingKey: string | null
  /** Why the last accept did nothing: a save error, a 429 wait, or an undo that cannot be done. */
  saveError?: string
  /** A 429 on a save is being waited out; accepts are refused until it ends. */
  acceptsWaiting: boolean
  staleNotice: boolean
  status: string
}

export type ApplyToPost = (update: (current: PublicPostRecord) => PublicPostRecord) => void

/**
 * What the page and the panel must agree on, as plain fields read inside the functions (not only
 * reflected in disabled controls): Publish and Schedule set `submitting`, an accept save sets
 * `saving`. Either makes the other side refuse, so a late draft save can never unpublish a post
 * and a publish can never go out with an accept still pending.
 */
export interface PublishGuard {
  submitting: boolean
  saving: boolean
}

export interface UseSuggestionsInput {
  post: PublicPostRecord
  guard?: PublishGuard
  /** Tells the page a save started or ended, so it can disable Publish and Schedule. */
  onSavingChange?: (saving: boolean) => void
  /** The page replaces its record: with the reloaded post, or a local merge when the reload failed. */
  onSaved: ApplyToPost
  /** The post is gone or not ours: the page treats it as its own load failure. */
  onPostMissing: () => void
}

const emptyView = (key: string): View => ({
  key,
  phase: 'idle',
  answers: 0,
  unavailable: false,
  waiting: false,
  addedTags: [],
  savingKey: null,
  acceptsWaiting: false,
  staleNotice: false,
  status: '',
})

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

const tagNames = (post: PublicPostRecord): string[] => (post.tags ?? []).map((tag) => tag.name)

/** The post is gone or not ours: the page treats it as its own load failure. */
const isPostGone = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.status === 403 || (error.status === 404 && error.message === 'Post not found'))

/** Markdown as a server may hand it back: line endings and trailing whitespace can differ. */
const sameMarkdown = (a: string, b: string): boolean => {
  const normal = (value: string) =>
    value
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .trimEnd()

  return normal(a) === normal(b)
}

const hasParagraph = (markdown: string, text: string): boolean =>
  markdown.split(/\n\s*\n/).some((block) => block.trim() === text)

export const useSuggestions = ({
  post,
  guard: providedGuard,
  onSavingChange,
  onSaved,
  onPostMissing,
}: UseSuggestionsInput) => {
  const { user } = useAuth()
  const viewerId = user?.id ?? null
  const key = `${viewerId ?? 'guest'}:${post.id}`
  const [stored, setStored] = useState<View | null>(null)
  const view = stored?.key === key ? stored : emptyView(key)

  const ownGuard = useRef<PublishGuard>({ submitting: false, saving: false })
  const guard = providedGuard ?? ownGuard.current
  const epoch = useRef(0)
  const asks = useRef(0)
  const saving = useRef(false)
  const asking = useRef(false)
  const blockedUntil = useRef(0)
  const acceptBlockedUntil = useRef(0)
  const unavailable = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const acceptTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({
    post,
    onSaved,
    onPostMissing,
    onSavingChange,
    guard,
    key,
    viewerId,
    view,
  })
  latest.current = { post, onSaved, onPostMissing, onSavingChange, guard, key, viewerId, view }

  // A different viewer or post starts from nothing; leaving aborts and clears every timer.
  useEffect(() => {
    unavailable.current = false

    return () => {
      epoch.current += 1
      asks.current += 1
      if (saving.current) {
        latest.current.guard.saving = false
        latest.current.onSavingChange?.(false)
      }
      saving.current = false
      asking.current = false
      blockedUntil.current = 0
      acceptBlockedUntil.current = 0
      controller.current?.abort()
      controller.current = null
      if (timer.current !== undefined) clearTimeout(timer.current)
      if (acceptTimer.current !== undefined) clearTimeout(acceptTimer.current)
      timer.current = undefined
      acceptTimer.current = undefined
    }
  }, [key])

  const patch = useCallback((forKey: string, change: Partial<View>) => {
    setStored((previous) => ({
      ...(previous?.key === forKey ? previous : emptyView(forKey)),
      ...change,
    }))
  }, [])

  const ask = useCallback(() => {
    if (
      unavailable.current ||
      saving.current ||
      latest.current.guard.submitting ||
      Date.now() < blockedUntil.current
    ) {
      return
    }

    const forKey = latest.current.key
    const mine = epoch.current
    const seq = (asks.current += 1)
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    asking.current = true
    patch(forKey, { phase: 'loading', error: undefined, status: '', staleNotice: false })

    requestSuggestions(latest.current.post.id, { signal: abort.signal })
      .then((result) => {
        if (mine !== epoch.current || seq !== asks.current) return
        asking.current = false
        const accepted = latest.current.view.description
        patch(forKey, {
          phase: 'results',
          result,
          answers: latest.current.view.answers + 1,
          addedTags: [],
          // The same sentence stays accepted (with its Undo); a different one starts over.
          description:
            accepted && accepted.text === inertDescription(result.description)
              ? accepted
              : undefined,
          saveError: undefined,
          status: 'Suggestions ready.',
        })
      })
      .catch((error: unknown) => {
        if (mine !== epoch.current || seq !== asks.current || isAbort(error)) return
        asking.current = false
        const failure = suggestionsErrorState(error)
        if (failure.kind === 'unavailable') {
          unavailable.current = true
          patch(forKey, { phase: 'error', error: undefined, unavailable: true, status: '' })

          return
        }
        if (failure.kind === 'post-missing') {
          latest.current.onPostMissing()

          return
        }
        const change: Partial<View> = { phase: 'error', error: failure, status: '' }
        if (failure.waitMs !== undefined) {
          blockedUntil.current = Date.now() + failure.waitMs
          if (timer.current !== undefined) clearTimeout(timer.current)
          timer.current = setTimeout(() => {
            timer.current = undefined
            blockedUntil.current = 0
            patch(forKey, {
              waiting: false,
              phase: latest.current.view.result ? 'results' : 'idle',
              error: undefined,
            })
          }, failure.waitMs)
          change.waiting = true
        }
        patch(forKey, change)
      })
  }, [patch])

  const endSave = useCallback(() => {
    saving.current = false
    latest.current.guard.saving = false
    latest.current.onSavingChange?.(false)
  }, [])

  /** Save the draft once with the change, reload it, and tell the page. One at a time. */
  const commit = useCallback(
    async (
      itemKey: string,
      next: { content_markdown: string; tag_names: string[] },
      applied: Partial<View>,
    ) => {
      if (
        saving.current ||
        asking.current ||
        latest.current.guard.submitting ||
        Date.now() < acceptBlockedUntil.current
      ) {
        return
      }
      const mine = epoch.current
      const forKey = latest.current.key
      try {
        saving.current = true
        latest.current.guard.saving = true
        latest.current.onSavingChange?.(true)
        const current = latest.current.post
        const service = getEditorPostService()
        patch(forKey, { savingKey: itemKey, saveError: undefined, staleNotice: false })

        try {
          await service.saveDraft(String(current.id), {
            title: current.title,
            content_markdown: next.content_markdown,
            content_json: current.content_json || '{}',
            tag_names: next.tag_names,
          })
        } catch (error: unknown) {
          if (mine !== epoch.current) return
          const change: Partial<View> = { savingKey: null, saveError: SAVE_FAILED_TEXT }
          if (error instanceof ApiError && error.status === 429) {
            const waitMs = coverWaitMs(error)
            const waitText = coverRateLimitText(waitMs)
            acceptBlockedUntil.current = Date.now() + waitMs
            if (acceptTimer.current !== undefined) clearTimeout(acceptTimer.current)
            acceptTimer.current = setTimeout(() => {
              acceptTimer.current = undefined
              acceptBlockedUntil.current = 0
              patch(forKey, {
                acceptsWaiting: false,
                // Only the wait message goes with the wait; a newer error stays.
                ...(latest.current.view.saveError === waitText ? { saveError: undefined } : {}),
              })
            }, waitMs)
            change.acceptsWaiting = true
            change.saveError = waitText
          }
          patch(forKey, change)
          if (error instanceof ApiError && error.status === 403) {
            patch(forKey, { saveError: FORBIDDEN_TEXT })
          }
          if (
            error instanceof ApiError &&
            error.status === 404 &&
            error.message === 'Post not found'
          ) {
            latest.current.onPostMissing()
          }

          return
        }
        if (mine !== epoch.current) return

        let reloaded: PublicPostRecord | null = null
        try {
          const viewer = latest.current.viewerId
          reloaded =
            viewer === null ? null : await service.loadEditablePost(String(current.id), viewer)
        } catch (error: unknown) {
          reloaded = null
          if (mine === epoch.current && isPostGone(error)) latest.current.onPostMissing()
        }
        if (mine !== epoch.current) return

        // The cover picker owns the cover: a choice made while this reload ran must survive it.
        const merge = (page: PublicPostRecord): PublicPostRecord =>
          reloaded
            ? { ...reloaded, cover_media_id: page.cover_media_id }
            : {
                ...page,
                content_markdown: next.content_markdown,
                tags: next.tag_names.map(
                  (name) => page.tags?.find((tag) => tag.name === name) ?? { id: 0, name },
                ),
              }
        // Update the refs now: a click before the next render must build on this change.
        latest.current.post = merge(latest.current.post)
        latest.current.view = {
          ...latest.current.view,
          ...applied,
          savingKey: null,
          staleNotice: reloaded === null,
        }
        latest.current.onSaved(merge)
        patch(forKey, { ...applied, savingKey: null, staleNotice: reloaded === null })
      } finally {
        if (mine === epoch.current && saving.current) endSave()
      }
    },
    [endSave, patch],
  )

  const addTag = useCallback(
    (name: string) => {
      if (saving.current) return
      const { post: current, view: now } = latest.current
      const tags = tagNames(current)
      const nextTags = withSuggestedTag(tags, name)
      if (nextTags.length === tags.length) return
      const added = nextTags[nextTags.length - 1]

      void commit(
        `tag:${name}`,
        { content_markdown: current.content_markdown, tag_names: nextTags },
        { addedTags: [...now.addedTags, added], status: `Added tag ${added}.` },
      )
    },
    [commit],
  )

  const undoTag = useCallback(
    (name: string) => {
      if (saving.current) return
      const { post: current, view: now } = latest.current
      const nextTags = withoutSuggestedTag(tagNames(current), name)

      void commit(
        `tag:${name}`,
        { content_markdown: current.content_markdown, tag_names: nextTags },
        {
          addedTags: now.addedTags.filter((tag) => tag !== name.toLowerCase()),
          status: `Removed tag ${name}.`,
        },
      )
    },
    [commit],
  )

  const addDescription = useCallback(() => {
    if (saving.current) return
    const { post: current, view: now } = latest.current
    const text = inertDescription(now.result?.description)
    if (!text || now.description) return
    if (hasParagraph(current.content_markdown, text)) {
      patch(latest.current.key, { status: 'That sentence is already in the post.' })

      return
    }
    const inserted = insertDescription(current.content_markdown, text)

    void commit(
      'description',
      { content_markdown: inserted.next, tag_names: tagNames(current) },
      { description: { ...inserted, text }, status: 'Added the description.' },
    )
  }, [commit, patch])

  const undoDescription = useCallback(() => {
    if (saving.current) return
    const { post: current, view: now } = latest.current
    if (!now.description) return
    // Only the exact text this panel produced is undone: nothing is searched for elsewhere.
    if (sameMarkdown(current.content_markdown, now.description.next) === false) {
      patch(latest.current.key, { saveError: UNDO_FAILED_TEXT, status: '' })

      return
    }

    void commit(
      'description',
      { content_markdown: now.description.previous, tag_names: tagNames(current) },
      { description: undefined, status: 'Removed the description.' },
    )
  }, [commit, patch])

  const grouped = useMemo(() => {
    if (!view.result) return null
    const base = tagNames(post).filter((tag) => !view.addedTags.includes(tag.toLowerCase()))

    return groupSuggestedTags(view.result.tags, base)
  }, [post, view.addedTags, view.result])
  const description = view.result ? inertDescription(view.result.description) : ''

  return {
    phase: view.phase,
    /** Results stay on screen through a later failure, until a new answer replaces them. */
    hasResults: view.result !== undefined,
    answers: view.answers,
    error: view.error,
    unavailable: view.unavailable,
    waiting: view.waiting,
    existing: grouped?.existing ?? [],
    fresh: grouped?.fresh ?? [],
    addedTags: view.addedTags,
    description,
    descriptionAdded: view.description !== undefined,
    savingKey: view.savingKey,
    saveError: view.saveError,
    acceptsWaiting: view.acceptsWaiting,
    staleNotice: view.staleNotice,
    status: view.status,
    ask,
    addTag,
    undoTag,
    addDescription,
    undoDescription,
  }
}

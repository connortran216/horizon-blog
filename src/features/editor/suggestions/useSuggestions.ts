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
 * called it. A 503 means the feature is switched off: it latches for the page visit, with no
 * message beyond one plain line.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '../../../context/AuthContext'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import { getEditorPostService } from '../editor-post.service'
import { requestSuggestions } from './suggestions.api'
import {
  groupSuggestedTags,
  inertDescription,
  insertDescription,
  suggestionsErrorState,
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
  /** A 429 wait is running. */
  waiting: boolean
  addedTags: string[]
  description?: { previous: string; next: string }
  savingKey: string | null
  saveFailed: boolean
  staleNotice: boolean
  status: string
}

export type ApplyToPost = (update: (current: PublicPostRecord) => PublicPostRecord) => void

export interface UseSuggestionsInput {
  post: PublicPostRecord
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
  saveFailed: false,
  staleNotice: false,
  status: '',
})

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

const tagNames = (post: PublicPostRecord): string[] => (post.tags ?? []).map((tag) => tag.name)

export const useSuggestions = ({ post, onSaved, onPostMissing }: UseSuggestionsInput) => {
  const { user } = useAuth()
  const viewerId = user?.id ?? null
  const key = `${viewerId ?? 'guest'}:${post.id}`
  const [stored, setStored] = useState<View | null>(null)
  const view = stored?.key === key ? stored : emptyView(key)

  const epoch = useRef(0)
  const asks = useRef(0)
  const saving = useRef(false)
  const blockedUntil = useRef(0)
  const unavailable = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({ post, onSaved, onPostMissing, key, viewerId, view })
  latest.current = { post, onSaved, onPostMissing, key, viewerId, view }

  // A different viewer or post starts from nothing; leaving aborts and clears every timer.
  useEffect(() => {
    unavailable.current = false

    return () => {
      epoch.current += 1
      asks.current += 1
      saving.current = false
      blockedUntil.current = 0
      controller.current?.abort()
      controller.current = null
      if (timer.current !== undefined) clearTimeout(timer.current)
      timer.current = undefined
    }
  }, [key])

  const patch = useCallback((forKey: string, change: Partial<View>) => {
    setStored((previous) => ({
      ...(previous?.key === forKey ? previous : emptyView(forKey)),
      ...change,
    }))
  }, [])

  const ask = useCallback(() => {
    if (unavailable.current || saving.current || Date.now() < blockedUntil.current) return

    const forKey = latest.current.key
    const mine = epoch.current
    const seq = (asks.current += 1)
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    patch(forKey, { phase: 'loading', error: undefined, status: '', staleNotice: false })

    requestSuggestions(latest.current.post.id, { signal: abort.signal })
      .then((result) => {
        if (mine !== epoch.current || seq !== asks.current) return
        patch(forKey, {
          phase: 'results',
          result,
          answers: latest.current.view.answers + 1,
          // The new answer starts a new set of accepted items.
          addedTags: [],
          description: undefined,
          saveFailed: false,
          status: 'Suggestions ready.',
        })
      })
      .catch((error: unknown) => {
        if (mine !== epoch.current || seq !== asks.current || isAbort(error)) return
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
        if (failure.kind === 'rate-limited' && failure.waitMs !== undefined) {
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

  /** Save the draft once with the change, reload it, and tell the page. One at a time. */
  const commit = useCallback(
    async (
      itemKey: string,
      next: { content_markdown: string; tag_names: string[] },
      applied: Partial<View>,
    ) => {
      if (saving.current) return
      saving.current = true
      const mine = epoch.current
      const forKey = latest.current.key
      const current = latest.current.post
      const service = getEditorPostService()
      patch(forKey, { savingKey: itemKey, saveFailed: false, staleNotice: false })

      try {
        await service.saveDraft(String(current.id), {
          title: current.title,
          content_markdown: next.content_markdown,
          content_json: current.content_json || '{}',
          tag_names: next.tag_names,
        })
      } catch {
        if (mine !== epoch.current) return
        saving.current = false
        patch(forKey, { savingKey: null, saveFailed: true })

        return
      }
      if (mine !== epoch.current) return

      let reloaded: PublicPostRecord | null = null
      try {
        const viewer = latest.current.viewerId
        reloaded =
          viewer === null ? null : await service.loadEditablePost(String(current.id), viewer)
      } catch {
        reloaded = null
      }
      if (mine !== epoch.current) return

      saving.current = false
      if (reloaded) {
        const fresh = reloaded
        latest.current.onSaved(() => fresh)
      } else {
        latest.current.onSaved((page) => ({
          ...page,
          content_markdown: next.content_markdown,
          tags: next.tag_names.map(
            (name) => page.tags?.find((tag) => tag.name === name) ?? { id: 0, name },
          ),
        }))
      }
      patch(forKey, { ...applied, savingKey: null, staleNotice: reloaded === null })
    },
    [patch],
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
    const inserted = insertDescription(current.content_markdown, text)

    void commit(
      'description',
      { content_markdown: inserted.next, tag_names: tagNames(current) },
      { description: inserted, status: 'Added the description.' },
    )
  }, [commit])

  const undoDescription = useCallback(() => {
    if (saving.current) return
    const { post: current, view: now } = latest.current
    if (!now.description) return
    const text = inertDescription(now.result?.description)
    const markdown =
      current.content_markdown === now.description.next
        ? now.description.previous
        : current.content_markdown.replace(`${text}\n\n`, '')

    void commit(
      'description',
      { content_markdown: markdown, tag_names: tagNames(current) },
      { description: undefined, status: 'Removed the description.' },
    )
  }, [commit])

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
    saveFailed: view.saveFailed,
    staleNotice: view.staleNotice,
    status: view.status,
    ask,
    addTag,
    undoTag,
    addDescription,
    undoDescription,
  }
}

/**
 * The cover picker's state: the post's images as candidates, their thumbnails, and one save at a
 * time. A choice is sent at once (the cover is its own resource, nothing to do with Publish) and
 * shown while it is pending; a failed save puts the previous choice back.
 *
 * State belongs to one viewer and one post: it is stored with that key, so switching either shows
 * nothing of the other, and an answer that arrives after the switch is dropped. The pending save
 * is aborted and the 429 wait cleared when the key changes or the page unmounts. A choice is
 * refused for the length of a 429 wait whichever control it came from, not only by disabling it.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '../../context/AuthContext'
import { getBlogService } from '../../core'
import { resolveMediaSources, type ResolvedMediaSource } from '../media/media.api'
import { setPostCover } from './cover.api'
import {
  coverCandidates,
  coverErrorText,
  hasExternalImages,
  type CoverCandidate,
  type CoverFailure,
} from './coverPicker.logic'

export type CoverStatus = 'idle' | 'saving' | 'saved' | 'error'
export type CoverThumbsStatus = 'idle' | 'loading' | 'ready'

interface View {
  key: string
  /** The choice being saved, shown while it is pending. `undefined` when nothing is pending. */
  pending?: number | null
  status: CoverStatus
  failure?: CoverFailure
  blocked: boolean
  /** Media the backend said this post no longer holds. */
  gone: number[]
  /** Changes when the candidate list is re-derived after a 404, so the effect re-runs. */
  reloads: number
}

interface Thumbs {
  signature: string
  status: CoverThumbsStatus
  sources: Record<string, ResolvedMediaSource>
}

export interface UseCoverPickerInput {
  postId: number
  markdown: string
  coverMediaId: number | null
  /** The server's answer: the cover id now in force (`null` for the first image). */
  onSaved: (coverMediaId: number | null) => void
  /** The post is gone or not ours: the page treats it as its own load failure. */
  onPostMissing: () => void
}

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

export const useCoverPicker = ({
  postId,
  markdown,
  coverMediaId,
  onSaved,
  onPostMissing,
}: UseCoverPickerInput) => {
  const { user } = useAuth()
  const viewerId = user?.id ?? null
  const key = `${viewerId ?? 'guest'}:${postId}`
  const [stored, setStored] = useState<View | null>(null)
  const [thumbs, setThumbs] = useState<Thumbs | null>(null)
  const view: View =
    stored?.key === key ? stored : { key, status: 'idle', blocked: false, gone: [], reloads: 0 }

  const epoch = useRef(0)
  const busy = useRef(false)
  const blockedUntil = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({ onSaved, onPostMissing, key })
  latest.current = { onSaved, onPostMissing, key }

  // A different viewer or post starts from nothing; leaving aborts and clears every timer.
  useEffect(() => {
    return () => {
      epoch.current += 1
      busy.current = false
      blockedUntil.current = 0
      controller.current?.abort()
      controller.current = null
      if (timer.current !== undefined) clearTimeout(timer.current)
      timer.current = undefined
    }
  }, [key])

  const candidates = useMemo(
    () =>
      coverCandidates(markdown, coverMediaId).filter(
        (candidate) => !view.gone.includes(candidate.mediaId),
      ),
    [markdown, coverMediaId, view.gone],
  )
  const idsSignature = candidates.map((candidate) => candidate.mediaId).join(',')
  const signature = `${key}|${idsSignature}|${view.reloads}`

  useEffect(() => {
    if (!idsSignature) return undefined
    let current = true
    setThumbs({ signature, status: 'loading', sources: {} })
    resolveMediaSources(idsSignature.split(','))
      .then((sources) => {
        if (current) setThumbs({ signature, status: 'ready', sources })
      })
      .catch(() => {
        // Every option keeps its label and a placeholder; the choice still works.
        if (current) setThumbs({ signature, status: 'ready', sources: {} })
      })

    return () => {
      current = false
    }
  }, [signature, idsSignature])

  const patch = useCallback((forKey: string, change: Partial<View>) => {
    setStored((previous) => {
      const base: View =
        previous?.key === forKey
          ? previous
          : { key: forKey, status: 'idle', blocked: false, gone: [], reloads: 0 }

      return { ...base, ...change }
    })
  }, [])

  const choose = useCallback(
    (mediaId: number | null) => {
      if (busy.current || Date.now() < blockedUntil.current) return
      if (mediaId === coverMediaId) return

      const mine = epoch.current
      const forKey = latest.current.key
      const abort = new AbortController()
      controller.current = abort
      busy.current = true
      patch(forKey, { pending: mediaId, status: 'saving', failure: undefined })

      setPostCover(postId, mediaId, { signal: abort.signal })
        .then((saved) => {
          // The server changed, so the cached owner copy is stale whoever is looking now.
          getBlogService().invalidateCurrentUserPost(String(postId))
          if (mine !== epoch.current) return
          busy.current = false
          latest.current.onSaved(saved.coverMediaId)
          patch(forKey, { pending: undefined, status: 'saved', failure: undefined })
        })
        .catch((error: unknown) => {
          if (mine !== epoch.current || isAbort(error)) return
          busy.current = false
          const failure = coverErrorText(error)
          const change: Partial<View> = { pending: undefined, status: 'error', failure }
          if (failure.kind === 'media-missing' && mediaId !== null) {
            change.gone = [...view.gone, mediaId]
            change.reloads = view.reloads + 1
          }
          if (failure.kind === 'rate-limited' && failure.waitMs !== undefined) {
            blockedUntil.current = Date.now() + failure.waitMs
            if (timer.current !== undefined) clearTimeout(timer.current)
            timer.current = setTimeout(() => {
              timer.current = undefined
              blockedUntil.current = 0
              patch(forKey, { blocked: false, status: 'idle', failure: undefined })
            }, failure.waitMs)
            change.blocked = true
          }
          patch(forKey, change)
          if (failure.kind === 'post-missing') latest.current.onPostMissing()
        })
    },
    [coverMediaId, patch, postId, view.gone, view.reloads],
  )

  const value = view.pending !== undefined ? view.pending : coverMediaId

  return {
    candidates: candidates as CoverCandidate[],
    hasExternal: hasExternalImages(markdown),
    /** The option shown as chosen: the pending choice while saving, else the saved cover. */
    value,
    status: view.status,
    failure: view.failure,
    saving: view.status === 'saving',
    blocked: view.blocked,
    thumbs: thumbs?.signature === signature ? thumbs : null,
    choose,
  }
}

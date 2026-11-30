import { useCallback, useEffect, useRef, useState } from 'react'

import {
  normalizeLinkCard,
  serializeLinkCard,
  youTubeWatchUrl,
} from '../../../core/utils/embed-blocks.mjs'
import type { EmbedInsert } from '../../../components/editor/embedInsert'
import {
  INVALID_LINK_MESSAGE,
  NO_PREVIEW_MESSAGE,
  classifyLink,
  previewErrorState,
  type LinkClassification,
  type PreviewErrorState,
} from './embedDialog.logic'
import { fetchLinkPreview } from './linkPreview.api'

type NormalizedCard = NonNullable<ReturnType<typeof normalizeLinkCard>>

export interface UseEmbedDialogOptions {
  isOpen: boolean
  /** Inserts into the editor that asked; returns false when nothing could be inserted. */
  insert: ((payload: EmbedInsert) => boolean) | null
  onClose: () => void
  /** Injected in tests; the network call in production. */
  fetchPreview?: typeof fetchLinkPreview
}

export type EmbedDialogPhase = 'idle' | 'loading' | 'youtube' | 'card' | 'error'

export interface EmbedDialogState {
  value: string
  phase: EmbedDialogPhase
  classification: LinkClassification
  card: NormalizedCard | null
  error: PreviewErrorState | null
  fieldError: string | null
  /** True while a 429/503 wait is running; the preview button stays disabled. */
  waiting: boolean
  canInsertPlainLink: boolean
}

const MAX_WAIT_MS = 120_000

export const useEmbedDialog = ({
  isOpen,
  insert,
  onClose,
  fetchPreview = fetchLinkPreview,
}: UseEmbedDialogOptions) => {
  const [value, setValueState] = useState('')
  const [phase, setPhase] = useState<EmbedDialogPhase>('idle')
  const [card, setCard] = useState<NormalizedCard | null>(null)
  const [error, setError] = useState<PreviewErrorState | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [waiting, setWaiting] = useState(false)
  const controllerRef = useRef<AbortController | null>(null)
  const waitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Read by every entry point (Enter, the button, "Try again"), so a wait cannot be skipped.
  const waitingRef = useRef(false)

  const classification = classifyLink(value)

  const abort = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  const clearWait = useCallback(() => {
    if (waitTimerRef.current) {
      clearTimeout(waitTimerRef.current)
      waitTimerRef.current = null
    }
    waitingRef.current = false
    setWaiting(false)
  }, [])

  const reset = useCallback(() => {
    abort()
    clearWait()
    setValueState('')
    setPhase('idle')
    setCard(null)
    setError(null)
    setFieldError(null)
  }, [abort, clearWait])

  // Closing the dialog, however it happens, cancels a request in flight and clears the form.
  useEffect(() => {
    if (!isOpen) {
      reset()
    }

    return () => {
      abort()
      if (waitTimerRef.current) clearTimeout(waitTimerRef.current)
    }
  }, [abort, isOpen, reset])

  const setValue = useCallback(
    (next: string) => {
      abort()
      setValueState(next)
      setPhase('idle')
      setCard(null)
      setError(null)
      setFieldError(null)
    },
    [abort],
  )

  const requestPreview = useCallback(async () => {
    if (waitingRef.current) {
      return
    }

    const link = classifyLink(value)

    if (link.kind === 'empty' || link.kind === 'invalid') {
      setFieldError(INVALID_LINK_MESSAGE)
      return
    }

    setFieldError(null)
    setError(null)
    setCard(null)

    if (link.kind === 'youtube') {
      abort()
      setPhase('youtube')
      return
    }

    abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setPhase('loading')

    try {
      const preview = await fetchPreview(link.url, { signal: controller.signal })

      if (controller.signal.aborted) {
        return
      }

      const normalized = normalizeLinkCard(preview)

      if (!normalized) {
        // The server answered with something this page will not render: treat it as no preview.
        setError({ kind: 'unavailable', message: NO_PREVIEW_MESSAGE })
        setPhase('error')
        return
      }

      setCard(normalized)
      setPhase('card')
    } catch (caught) {
      if (controller.signal.aborted) {
        return
      }

      const state = previewErrorState(caught)

      setPhase('error')

      if (state.kind === 'invalid') {
        setFieldError(state.message)
        setError(null)
        return
      }

      setError(state)

      if (state.kind === 'rate-limited') {
        if (waitTimerRef.current) {
          clearTimeout(waitTimerRef.current)
        }
        waitingRef.current = true
        setWaiting(true)
        waitTimerRef.current = setTimeout(
          () => {
            waitTimerRef.current = null
            waitingRef.current = false
            setWaiting(false)
          },
          Math.min(state.waitMs, MAX_WAIT_MS),
        )
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
      }
    }
  }, [abort, fetchPreview, value])

  const place = useCallback(
    (payload: EmbedInsert) => {
      const inserted = insert?.(payload) ?? false

      if (inserted) {
        onClose()
      }

      return inserted
    },
    [insert, onClose],
  )

  const insertVideo = useCallback(() => {
    const link = classifyLink(value)

    if (link.kind !== 'youtube') {
      return false
    }

    return place({
      type: 'block',
      language: 'youtube',
      text: youTubeWatchUrl({ id: link.id, start: link.start }),
    })
  }, [place, value])

  const insertCard = useCallback(() => {
    const text = card ? serializeLinkCard(card) : null

    if (!text) {
      return false
    }

    return place({ type: 'block', language: 'link-card', text })
  }, [card, place])

  const insertPlainLink = useCallback(() => {
    const link = classifyLink(value)

    if (link.kind === 'empty' || link.kind === 'invalid') {
      return false
    }

    return place({ type: 'link', url: value.trim() })
  }, [place, value])

  const close = useCallback(() => {
    reset()
    onClose()
  }, [onClose, reset])

  const state: EmbedDialogState = {
    value,
    phase,
    classification,
    card,
    error,
    fieldError,
    waiting,
    canInsertPlainLink: classification.kind === 'web' || classification.kind === 'youtube',
  }

  return { ...state, setValue, requestPreview, insertVideo, insertCard, insertPlainLink, close }
}

export type EmbedDialogController = ReturnType<typeof useEmbedDialog>

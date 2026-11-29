import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../core/services/api.service'
import {
  topicAdminErrorCopy,
  type TopicDraft,
  type TopicErrorContext,
  type TopicErrorCopy,
} from './topics-admin.logic'
import { getTopicsAdminService } from './topics-admin.service'
import type { AdminTopic, UpdateTopicInput } from './topics-admin.types'

/**
 * One key per target and operation: `create`, `edit:<id>`, `toggle:<id>`.
 * Pending, error and the in-flight guard are all keyed by these, so an action
 * only ever reads, sets or clears its own entry.
 */
export const CREATE_KEY = 'create'
export const editKey = (id: number): string => `edit:${id}`
export const toggleKey = (id: number): string => `toggle:${id}`

export type PendingMap = Readonly<Record<string, true>>
export type ErrorMap = Readonly<Record<string, TopicErrorCopy>>

/** The server's list order: name case-insensitively, then id. */
const byName = (a: AdminTopic, b: AdminTopic): number => {
  const left = a.name.toLowerCase()
  const right = b.name.toLowerCase()
  if (left < right) return -1
  if (left > right) return 1
  return a.id - b.id
}

export const useTopicAdmin = () => {
  const [topics, setTopics] = useState<AdminTopic[]>([])
  const [loading, setLoading] = useState(true)
  const [reloading, setReloading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [listDenied, setListDenied] = useState(false)
  const [pending, setPending] = useState<PendingMap>({})
  const [errors, setErrors] = useState<ErrorMap>({})
  const [notice, setNotice] = useState<string | null>(null)
  const service = getTopicsAdminService()
  // Synchronous twins of state, for guards that must hold between two clicks
  // that land before React has re-rendered.
  const inFlight = useRef(new Set<string>())
  const topicsRef = useRef<AdminTopic[]>(topics)
  topicsRef.current = topics

  const load = useCallback(async () => {
    // With rows on screen a reload happens in place; only an empty page shows
    // the blocking loading state.
    if (topicsRef.current.length > 0) setReloading(true)
    else setLoading(true)
    setListError(null)
    setListDenied(false)
    try {
      const response = await service.listTopics()
      setTopics(response.data)
    } catch (caught) {
      setListDenied(caught instanceof ApiError && caught.status === 403)
      setListError(
        caught instanceof ApiError && caught.status === 403
          ? 'Your account can no longer manage topics.'
          : 'The topics could not be loaded.',
      )
    } finally {
      setLoading(false)
      setReloading(false)
    }
  }, [service])

  useEffect(() => {
    void load()
  }, [load])

  const clearError = useCallback((key: string) => {
    setErrors((current) => {
      if (!(key in current)) return current
      const { [key]: _removed, ...rest } = current
      return rest
    })
  }, [])
  const clearNotice = useCallback(() => setNotice(null), [])

  /**
   * Runs one mutation and reports whether the server accepted it. Rows are only
   * ever written from `response.data`, so nothing shows as applied before the
   * server says so and a failure leaves the list exactly as it was. The same
   * key cannot run twice at once (the second call returns `false`), and the
   * `finally` clears only this key.
   */
  const run = async (
    key: string,
    request: () => Promise<{ data: AdminTopic }>,
    apply: (current: AdminTopic[], saved: AdminTopic) => AdminTopic[],
    successNotice: (saved: AdminTopic) => string,
    errorContext: Omit<TopicErrorContext, 'topics'> = {},
  ): Promise<boolean> => {
    if (inFlight.current.has(key)) return false
    inFlight.current.add(key)
    setPending((current) => ({ ...current, [key]: true }))
    clearError(key)
    setNotice(null)
    try {
      const response = await request()
      setTopics((current) => apply(current, response.data))
      setNotice(successNotice(response.data))
      return true
    } catch (caught) {
      const copy = topicAdminErrorCopy(caught, { ...errorContext, topics: topicsRef.current })
      setErrors((current) => ({ ...current, [key]: copy }))
      return false
    } finally {
      inFlight.current.delete(key)
      setPending((current) => {
        const { [key]: _done, ...rest } = current
        return rest
      })
    }
  }

  const replaceRow = (current: AdminTopic[], saved: AdminTopic) =>
    current.map((topic) => (topic.id === saved.id ? saved : topic)).sort(byName)

  const createTopic = (draft: TopicDraft): Promise<boolean> =>
    run(
      CREATE_KEY,
      () => service.createTopic(draft),
      (current, saved) => [...current, saved].sort(byName),
      () => 'Topic added.',
      { name: draft.name, slug: draft.slug },
    )

  const updateTopic = (id: number, patch: UpdateTopicInput): Promise<boolean> =>
    run(
      editKey(id),
      () => service.updateTopic(id, patch),
      replaceRow,
      () => 'Topic updated.',
      { name: patch.name, selfId: id },
    )

  const setHidden = (id: number, hidden: boolean): Promise<boolean> =>
    run(
      toggleKey(id),
      () => service.updateTopic(id, { hidden }),
      replaceRow,
      (saved) => (hidden ? `${saved.name} is hidden.` : `${saved.name} is visible again.`),
    )

  return {
    topics,
    loading,
    reloading,
    listError,
    listDenied,
    reload: load,
    pending,
    errors,
    notice,
    clearError,
    clearNotice,
    createTopic,
    updateTopic,
    setHidden,
  }
}

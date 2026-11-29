import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../../core/services/api.service'
import { topicAdminErrorCopy, type TopicDraft, type TopicErrorCopy } from './topics-admin.logic'
import { getTopicsAdminService } from './topics-admin.service'
import type { AdminTopic, UpdateTopicInput } from './topics-admin.types'

export interface TopicMutationError extends TopicErrorCopy {
  topicId: number | 'create'
}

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
  const [listError, setListError] = useState<string | null>(null)
  const [listDenied, setListDenied] = useState(false)
  const [pendingId, setPendingId] = useState<number | 'create' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<TopicMutationError | null>(null)
  const service = getTopicsAdminService()

  const load = useCallback(async () => {
    setLoading(true)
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
    }
  }, [service])

  useEffect(() => {
    void load()
  }, [load])

  /**
   * Runs one mutation and reports whether the server accepted it. Rows are only
   * ever written from `response.data`, so nothing shows as applied before the
   * server says so and a failure leaves the list exactly as it was.
   */
  const run = async (
    target: number | 'create',
    request: () => Promise<{ data: AdminTopic }>,
    apply: (current: AdminTopic[], saved: AdminTopic) => AdminTopic[],
    successNotice: (saved: AdminTopic) => string,
    slugGiven = false,
  ): Promise<boolean> => {
    setPendingId(target)
    setMutationError(null)
    setNotice(null)
    try {
      const response = await request()
      setTopics((current) => apply(current, response.data))
      setNotice(successNotice(response.data))
      return true
    } catch (caught) {
      setMutationError({ topicId: target, ...topicAdminErrorCopy(caught, { slugGiven }) })
      return false
    } finally {
      setPendingId(null)
    }
  }

  const replaceRow = (current: AdminTopic[], saved: AdminTopic) =>
    current.map((topic) => (topic.id === saved.id ? saved : topic))

  const createTopic = (draft: TopicDraft): Promise<boolean> =>
    run(
      'create',
      () => service.createTopic(draft),
      (current, saved) => [...current, saved].sort(byName),
      () => 'Topic added.',
      draft.slug !== '',
    )

  const updateTopic = (id: number, patch: UpdateTopicInput): Promise<boolean> =>
    run(
      id,
      () => service.updateTopic(id, patch),
      replaceRow,
      () => 'Topic updated.',
    )

  const setHidden = (id: number, hidden: boolean): Promise<boolean> =>
    run(
      id,
      () => service.updateTopic(id, { hidden }),
      replaceRow,
      (saved) => (hidden ? `${saved.name} is hidden.` : `${saved.name} is visible again.`),
    )

  const clearMutationError = useCallback(() => setMutationError(null), [])
  const clearNotice = useCallback(() => setNotice(null), [])

  return {
    topics,
    loading,
    listError,
    listDenied,
    reload: load,
    pendingId,
    notice,
    mutationError,
    clearMutationError,
    clearNotice,
    createTopic,
    updateTopic,
    setHidden,
  }
}

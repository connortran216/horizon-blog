/**
 * Every visible topic a reader can pick as an interest.
 *
 * Not `usePublicTopics`: that hook drops topics without posts and hides failures, and here a
 * topic with no posts yet is still a valid interest and a failure must be shown with a retry.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { getBlogService, isTopicSlug } from '../../core'

export interface TopicChoice {
  slug: string
  name: string
}

export type TopicChoicesState =
  | { status: 'loading'; topics: TopicChoice[] }
  | { status: 'ready'; topics: TopicChoice[] }
  | { status: 'error'; topics: TopicChoice[] }

export interface UseTopicChoices {
  state: TopicChoicesState
  /** Loads the list again; `fresh` skips the cache (after the server refused a hidden topic). */
  reload: (options?: { fresh?: boolean }) => Promise<TopicChoice[] | null>
}

export const useTopicChoices = (): UseTopicChoices => {
  const [state, setState] = useState<TopicChoicesState>({ status: 'loading', topics: [] })
  const mounted = useRef(true)

  const reload = useCallback(async (options?: { fresh?: boolean }) => {
    setState((previous) => ({ status: 'loading', topics: previous.topics }))
    try {
      const items = await getBlogService().getPublicTopics(options)
      const topics = items
        .filter((topic) => isTopicSlug(topic.slug))
        .map((topic) => ({ slug: topic.slug, name: topic.name }))
      if (mounted.current) setState({ status: 'ready', topics })
      return topics
    } catch (failure: unknown) {
      console.error('Failed to load topics:', failure)
      if (mounted.current) setState((previous) => ({ status: 'error', topics: previous.topics }))
      return null
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void reload()
    return () => {
      mounted.current = false
    }
  }, [reload])

  return { state, reload }
}

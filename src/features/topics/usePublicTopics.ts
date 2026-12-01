/**
 * The topics the topic row links to, or `[]`.
 *
 * Like the most-read list, it exposes no loading or error state: the row is absent
 * until there is something to show, so nothing on Home or /blog can wait on this
 * request, and a failure (a 429 included) looks exactly like an empty list. One
 * request on mount; an answer that arrives after unmount is ignored.
 */

import { useEffect, useState } from 'react'

import { getBlogService } from '../../core'
import { topicsWithPosts, type TopicLink } from './topics.presentation'

export interface PublicTopicsState {
  topics: TopicLink[]
  /** True once the request has answered, by success or failure. */
  settled: boolean
}

/**
 * The same list with whether it has settled, for a caller that must not act on `[]` while the
 * request is still out (the /blog topic control naming an applied slug).
 */
export const usePublicTopicsState = (): PublicTopicsState => {
  const [state, setState] = useState<PublicTopicsState>({ topics: [], settled: false })

  useEffect(() => {
    let current = true

    // Started inside a promise, so a service that cannot answer (a thrown error, not
    // just a rejection) is an absent row like any other failure, never a crashed page.
    Promise.resolve()
      .then(() => getBlogService().getPublicTopics())
      .then((items) => {
        if (current) setState({ topics: topicsWithPosts(items), settled: true })
      })
      .catch((failure: unknown) => {
        if (!current) return
        console.error('Failed to load topics:', failure)
        setState({ topics: [], settled: true })
      })

    return () => {
      current = false
    }
  }, [])

  return state
}

export const usePublicTopics = (): TopicLink[] => usePublicTopicsState().topics

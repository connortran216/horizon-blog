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

export const usePublicTopics = (): TopicLink[] => {
  const [topics, setTopics] = useState<TopicLink[]>([])

  useEffect(() => {
    let current = true

    // Started inside a promise, so a service that cannot answer (a thrown error, not
    // just a rejection) is an absent row like any other failure, never a crashed page.
    Promise.resolve()
      .then(() => getBlogService().getPublicTopics())
      .then((items) => {
        if (current) setTopics(topicsWithPosts(items))
      })
      .catch((failure: unknown) => {
        if (!current) return
        console.error('Failed to load topics:', failure)
        setTopics([])
      })

    return () => {
      current = false
    }
  }, [])

  return topics
}

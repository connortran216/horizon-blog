/**
 * The most-read list for Home, or `[]`.
 *
 * Deliberately exposes no loading or error state: the block is absent until
 * there is something to show, so nothing on the page can wait on this request,
 * and a failure or a slow answer (the repository's deadline) looks exactly like
 * an empty list. The service already maps every non-`most_read` answer to `[]`.
 *
 * An answer that lands after unmount is ignored, and nothing re-fetches, so a
 * late response cannot make the block appear after the page has settled.
 */

import { useEffect, useState } from 'react'

import { BlogPostSummary, getBlogService } from '../../core'

export const useMostReadPosts = (): BlogPostSummary[] => {
  const [posts, setPosts] = useState<BlogPostSummary[]>([])

  useEffect(() => {
    let current = true

    getBlogService()
      .getMostReadPosts()
      .then((nextPosts) => {
        if (current) setPosts(nextPosts)
      })
      .catch(() => {
        // The service never throws; this only guards a rejected promise from a
        // replaced service so it cannot surface as an unhandled rejection.
        if (current) setPosts([])
      })

    return () => {
      current = false
    }
  }, [])

  return posts
}

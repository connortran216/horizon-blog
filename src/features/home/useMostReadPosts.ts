/**
 * The most-read list for Home, or `[]`.
 *
 * Deliberately exposes no loading or error state: the block is absent until
 * there is something to show, so nothing on the page can wait on this request,
 * and a failure or a slow answer looks exactly like an empty list. The service
 * already maps every non-`most_read` answer to `[]`.
 *
 * The 3-second budget covers the whole request (headers and body), not just
 * time-to-headers. The repository aborts the request at that mark and this hook
 * also checks the wall clock, so an answer settling later is ignored even if
 * something upstream fails to abort. The signal is aborted on unmount, and
 * nothing re-fetches, so a late response cannot make the block appear after the
 * page has settled.
 */

import { useEffect, useState } from 'react'

import { BlogPostSummary, getBlogService } from '../../core'

/** Whole-request budget; keep equal to TRENDING_TIMEOUT_MS in blog.repository.ts. */
const MOST_READ_BUDGET_MS = 3000

export const useMostReadPosts = (): BlogPostSummary[] => {
  const [posts, setPosts] = useState<BlogPostSummary[]>([])

  useEffect(() => {
    let current = true
    const controller = new AbortController()
    const startedAt = Date.now()

    getBlogService()
      .getMostReadPosts(undefined, { signal: controller.signal })
      .then((nextPosts) => {
        if (current && Date.now() - startedAt < MOST_READ_BUDGET_MS) setPosts(nextPosts)
      })
      .catch(() => {
        // The service never throws; this only guards a rejected promise from a
        // replaced service so it cannot surface as an unhandled rejection.
        if (current) setPosts([])
      })

    return () => {
      current = false
      controller.abort()
    }
  }, [])

  return posts
}

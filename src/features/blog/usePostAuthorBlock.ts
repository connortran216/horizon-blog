import { useEffect, useState } from 'react'

import { getBlogService } from '../../core'
import type { BlogPostSummary, PublicAuthor } from '../../core/types/blog.types'
import { AUTHOR_BLOCK_PAGE_SIZE, authorBlockVisible, otherPostsFor } from './postAuthorBlock.logic'

export type AuthorBlockStatus = 'idle' | 'loading' | 'ready' | 'failed'

export interface PostAuthorBlockData {
  profile: PublicAuthor | null
  profileStatus: AuthorBlockStatus
  otherPosts: BlogPostSummary[]
  postsStatus: AuthorBlockStatus
}

const IDLE: PostAuthorBlockData = {
  profile: null,
  profileStatus: 'idle',
  otherPosts: [],
  postsStatus: 'idle',
}

/**
 * The author's public profile and first page of summaries, requested together once the article
 * is ready. Each answer is applied only if it is still for the same author, and never after
 * unmount; a failure of either one is a status, not an error.
 */
export const usePostAuthorBlock = ({
  authorId,
  currentPostId,
  enabled,
}: {
  authorId?: number
  currentPostId?: number
  enabled: boolean
}): PostAuthorBlockData => {
  const active = enabled && authorBlockVisible({ authorId })
  const [data, setData] = useState<PostAuthorBlockData>(IDLE)

  useEffect(() => {
    if (!active || authorId === undefined) {
      setData(IDLE)
      return
    }

    let isCurrent = true
    const service = getBlogService()
    const id = String(authorId)
    setData({ ...IDLE, profileStatus: 'loading', postsStatus: 'loading' })

    // Started inside a promise so even a call that throws before returning is a status, not an error.
    Promise.resolve()
      .then(() => service.getPublicAuthorProfile(id))
      .then((profile) => {
        if (isCurrent) setData((previous) => ({ ...previous, profile, profileStatus: 'ready' }))
      })
      .catch(() => {
        if (isCurrent) setData((previous) => ({ ...previous, profileStatus: 'failed' }))
      })

    Promise.resolve()
      .then(() => service.getPublicAuthorPosts(id, 1, AUTHOR_BLOCK_PAGE_SIZE))
      .then((page) => {
        if (isCurrent) {
          setData((previous) => ({
            ...previous,
            otherPosts: otherPostsFor(page.posts, currentPostId),
            postsStatus: 'ready',
          }))
        }
      })
      .catch(() => {
        if (isCurrent)
          setData((previous) => ({ ...previous, otherPosts: [], postsStatus: 'failed' }))
      })

    return () => {
      isCurrent = false
    }
  }, [active, authorId, currentPostId])

  return data
}

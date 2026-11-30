import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useAuth } from '../../../context/AuthContext'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import { getEditorPostService } from '../editor-post.service'
import { publishedPostId, publishedRedirect } from './publishedScreen.logic'

export type PublishedPostState =
  | { status: 'loading' }
  | { status: 'ready'; post: PublicPostRecord }
  /** The post is not live: the publish page is the place for it. */
  | { status: 'publish'; id: string }
  /** No usable id, or the post could not be loaded: the profile fallback. */
  | { status: 'fallback' }

/** Loads the post named by `?id=` for its owner. Keyed on the viewer; an older answer is dropped. */
export const usePublishedPost = (): PublishedPostState => {
  const [params] = useSearchParams()
  const { user } = useAuth()
  const id = publishedPostId(params.get('id'))
  const userId = user?.id
  const [state, setState] = useState<{ key: string; value: PublishedPostState } | null>(null)
  const key = `${userId ?? ''}:${id ?? ''}`

  useEffect(() => {
    if (id === null || userId === undefined) return undefined
    let current = true
    getEditorPostService()
      .loadEditablePost(id, userId)
      .then((post) => {
        if (!current) return
        setState({
          key,
          value:
            publishedRedirect(post) === null
              ? { status: 'ready', post }
              : { status: 'publish', id },
        })
      })
      .catch(() => {
        if (current) setState({ key, value: { status: 'fallback' } })
      })

    return () => {
      current = false
    }
  }, [id, userId, key])

  if (id === null) return { status: 'fallback' }
  if (state?.key === key) return state.value

  return { status: 'loading' }
}

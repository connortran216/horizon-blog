import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { decodePublicTagSegment, getBlogService } from '../../core'
import type { BlogArchiveSummary } from '../blog/blog.types'

const DEFAULT_PAGE_SIZE = 10

const parsePage = (value: string | null) => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

/**
 * The tag in the URL, decoded exactly once from the path as the browser sent it.
 *
 * Not `useParams`: the router has already decoded the path before it fills in the
 * params, so decoding again would turn a tag such as `%41` into `A`, and a
 * malformed sequence (`/tags/100%`) would arrive as the plausible name `100%`
 * instead of being refused. `undefined` means the URL is not a tag page.
 */
const tagFromPathname = (pathname: string): string | undefined =>
  decodePublicTagSegment(pathname.match(/^\/tags\/([^/]+)\/?$/)?.[1])

export const useTagArchive = (pageSize: number = DEFAULT_PAGE_SIZE) => {
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const tag = tagFromPathname(pathname)
  const page = parsePage(searchParams.get('page'))

  const [posts, setPosts] = useState<BlogArchiveSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(tag !== undefined)
  const [error, setError] = useState<string | null>(null)
  const [requestVersion, setRequestVersion] = useState(0)

  useEffect(() => {
    if (tag === undefined) {
      setPosts([])
      setTotal(0)
      setError(null)
      setLoading(false)
      return undefined
    }

    let cancelled = false

    const loadPosts = async () => {
      try {
        setLoading(true)
        setError(null)
        const response = await getBlogService().getPublishedTagPosts(tag, page, pageSize)

        if (cancelled) return

        setPosts(response.posts)
        setTotal(response.total)
      } catch (failure) {
        if (cancelled) return
        console.error('Failed to load tag posts:', failure)
        setPosts([])
        setTotal(0)
        setError('The blogs for this tag could not load right now.')
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadPosts()

    return () => {
      cancelled = true
    }
  }, [tag, page, pageSize, requestVersion])

  const setPage = (nextPage: number) => {
    const normalizedPage = Math.max(1, nextPage)
    const next = new URLSearchParams(searchParams)
    if (normalizedPage === 1) {
      next.delete('page')
    } else {
      next.set('page', String(normalizedPage))
    }
    setSearchParams(next)
  }

  const retry = () => setRequestVersion((value) => value + 1)

  return { tag, posts, total, page, loading, error, setPage, retry }
}

import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  decodePublicTagSegment,
  getBlogService,
  resolvePublicTagKey,
  tagResultBelongsToTag,
  toPublicTagPath,
} from '../../core'
import { languagePriorityArg, type LanguagePriority } from '../../core/utils/language-priority'
import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import type { BlogArchiveSummary } from '../blog/blog.types'
import { languageDividerPlacement } from '../blog/languageDivider.logic'
import { useLanguageOrderPageReset } from '../blog/useLanguageOrderPageReset'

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
const requestedTagFromPathname = (pathname: string): string | undefined =>
  decodePublicTagSegment(pathname.match(/^\/tags\/([^/]+)\/?$/)?.[1])

export const useTagArchive = (pageSize: number = DEFAULT_PAGE_SIZE) => {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTag = requestedTagFromPathname(pathname)
  // The tag is its key: `React` and `react` are one page. `undefined` is a name that
  // cannot be a tag (no key, a comma, past the backend's length limit).
  const tag = requestedTag === undefined ? undefined : resolvePublicTagKey(requestedTag)
  const page = parsePage(searchParams.get('page'))
  const { priority } = useLanguagePriority()
  /** The echo and page of the loaded list: the divider describes that list, not the URL's page now. */
  const [applied, setApplied] = useState<{ echo?: LanguagePriority; page: number }>({ page: 1 })

  const [posts, setPosts] = useState<BlogArchiveSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(tag !== undefined)
  const [error, setError] = useState<string | null>(null)
  const [requestVersion, setRequestVersion] = useState(0)

  useEffect(() => {
    if (tag === undefined || requestedTag === tag) return
    // Built from the key, never from the URL, so it stays a path on this site.
    navigate(`${toPublicTagPath(tag)}${search}${hash}`, { replace: true })
  }, [hash, navigate, requestedTag, search, tag])

  const resettingPage = useLanguageOrderPageReset(priority, page, () => {
    const next = new URLSearchParams(searchParams)
    next.delete('page')
    setSearchParams(next, { replace: true })
  })

  useEffect(() => {
    if (resettingPage) return undefined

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
        const response = await getBlogService().getPublishedTagPosts(
          tag,
          page,
          pageSize,
          ...languagePriorityArg(priority),
        )

        if (cancelled) return

        setApplied({ echo: response.languagePriority, page: response.page })

        // A page past the end of a real tag has no posts but the tag has some. Keep the
        // total, so the pager stays and the reader can go back; /blog does the same.
        if (response.posts.length === 0 && response.total > 0) {
          setPosts([])
          setTotal(response.total)
          return
        }

        // The backend ignores a tag it cannot resolve and returns the whole archive,
        // so a result is the tag's only when its posts carry the tag.
        if (!tagResultBelongsToTag(tag, response.posts)) {
          setPosts([])
          setTotal(0)
          return
        }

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
  }, [tag, page, pageSize, priority, requestVersion, resettingPage])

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

  // Tag lists come from /posts/summaries, which the backend groups by language.
  const languageDivider = useMemo(
    () =>
      languageDividerPlacement({
        posts,
        echo: applied.echo,
        grouped: true,
        languageFiltered: false,
        page: applied.page,
      }),
    [applied, posts],
  )

  return { tag, posts, total, page, loading, error, languageDivider, setPage, retry }
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ApiError,
  getBlogService,
  resolvePublicTopicSegment,
  toPublicTopicPath,
  topicResultBelongsToTopic,
  type PublicTopicDetail,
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
 * The topic in the URL, read once from the path as the browser sent it.
 *
 * Not `useParams`: the router has already decoded the path before it fills in the
 * params, so decoding again would turn `%2565` into a letter, and a malformed
 * sequence would arrive as a plausible name instead of being refused. `undefined`
 * means the URL is not a topic page.
 */
const topicFromPathname = (pathname: string) => {
  const match = pathname.match(/^\/topics\/([^/]+)(\/)?$/)
  const resolved = resolvePublicTopicSegment(match?.[1])
  return resolved
    ? { slug: resolved.slug, redirect: resolved.redirect || Boolean(match?.[2]) }
    : null
}

/**
 * A topic page's data: the topic itself and its posts, loaded separately so
 * paging does not ask for the topic again. A result is the topic's only when the
 * topic call succeeded for this slug, and its posts all carry the topic; the
 * page never shows a list under a topic the backend did not confirm.
 */
export const useTopicArchive = (pageSize: number = DEFAULT_PAGE_SIZE) => {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = topicFromPathname(pathname)
  const slug = requested?.slug
  const page = parsePage(searchParams.get('page'))
  const { priority } = useLanguagePriority()
  /** The echo and page of the loaded list: the divider describes that list, not the URL's page now. */
  const [applied, setApplied] = useState<{ echo?: LanguagePriority; page: number }>({ page: 1 })

  const [topic, setTopic] = useState<PublicTopicDetail | null>(null)
  const [topicLoading, setTopicLoading] = useState(slug !== undefined)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [topicVersion, setTopicVersion] = useState(0)

  const [posts, setPosts] = useState<BlogArchiveSummary[]>([])
  const [total, setTotal] = useState(0)
  const [listLoading, setListLoading] = useState(slug !== undefined)
  const [listError, setListError] = useState<string | null>(null)
  const [listVersion, setListVersion] = useState(0)

  const mustRedirect = requested?.redirect === true
  useEffect(() => {
    if (slug === undefined || !mustRedirect) return
    // Built from the validated slug, never from the URL, so it stays a path on this site.
    navigate(`${toPublicTopicPath(slug)}${search}${hash}`, { replace: true })
  }, [hash, mustRedirect, navigate, search, slug])

  useEffect(() => {
    setTopic(null)
    setNotFound(false)
    setError(null)
    if (slug === undefined) {
      setTopicLoading(false)
      return undefined
    }

    let cancelled = false
    setTopicLoading(true)

    const loadTopic = async () => {
      try {
        const detail = await getBlogService().getPublicTopic(slug)
        if (cancelled) return
        setTopic(detail)
      } catch (failure) {
        if (cancelled) return
        if (failure instanceof ApiError && failure.status === 404) {
          setNotFound(true)
          return
        }
        // Logged once, by the repository that made the request.
        setError('This topic could not load right now.')
      } finally {
        if (!cancelled) setTopicLoading(false)
      }
    }

    void loadTopic()

    return () => {
      cancelled = true
    }
  }, [slug, topicVersion])

  const resettingPage = useLanguageOrderPageReset(priority, page, () => {
    const next = new URLSearchParams(searchParams)
    next.delete('page')
    setSearchParams(next, { replace: true })
  })

  useEffect(() => {
    if (resettingPage) return undefined

    setPosts([])
    setTotal(0)
    setListError(null)
    if (slug === undefined) {
      setListLoading(false)
      return undefined
    }

    let cancelled = false
    setListLoading(true)

    const loadPosts = async () => {
      try {
        const response = await getBlogService().getPublishedTopicPosts(
          slug,
          page,
          pageSize,
          ...languagePriorityArg(priority),
        )
        if (cancelled) return

        setApplied({ echo: response.languagePriority, page: response.page })

        // A page past the end of a real topic has no posts but the topic has some. Keep
        // the total, so the pager stays and the reader can go back; /blog does the same.
        if (response.posts.length === 0 && response.total > 0) {
          setTotal(response.total)
          return
        }

        // A backend that ignores `topic=` returns the whole archive, so a list is the
        // topic's only when every post carries it.
        if (!topicResultBelongsToTopic(slug, response.posts)) return

        setPosts(response.posts)
        setTotal(response.total)
      } catch (failure) {
        if (cancelled) return
        console.error('Failed to load topic posts:', failure)
        setListError('The blogs in this topic could not load right now.')
      } finally {
        if (!cancelled) setListLoading(false)
      }
    }

    void loadPosts()

    return () => {
      cancelled = true
    }
  }, [slug, page, pageSize, priority, listVersion, resettingPage])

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

  const retryTopic = useCallback(() => setTopicVersion((value) => value + 1), [])
  const retryList = useCallback(() => setListVersion((value) => value + 1), [])

  // Topic lists come from /posts/summaries, which the backend groups by language.
  const visiblePosts = topic ? posts : []
  const languageDivider = useMemo(
    () =>
      languageDividerPlacement({
        posts: visiblePosts,
        echo: applied.echo,
        grouped: true,
        languageFiltered: false,
        page: applied.page,
      }),
    [applied, visiblePosts],
  )

  // Unknown: not a slug (no request was made) or the topic call said 404.
  const unknown = slug === undefined || notFound

  return {
    slug,
    topic,
    unknown,
    // Posts are shown only after the topic call has confirmed this slug.
    posts: visiblePosts,
    total: topic ? total : 0,
    page,
    topicLoading,
    listLoading: listLoading || topicLoading,
    error,
    listError,
    languageDivider,
    setPage,
    retryTopic,
    retryList,
  }
}

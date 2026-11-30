import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getBlogService } from '../../core'
import type { LanguagePriority } from '../../core/utils/language-priority'
import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import type { ArchiveSort } from '../../core/types/blog.types'
import { BlogArchiveSummary, BlogArchiveTag } from './blog.types'
import {
  hasArchiveFilters,
  readArchiveFilters,
  removeArchiveFilters,
  writeArchiveFilter,
  type ArchiveFilterKey,
} from './blogArchiveQuery.logic'
import { languageDividerPlacement } from './languageDivider.logic'
import { useLanguageOrderPageReset } from './useLanguageOrderPageReset'

const DEFAULT_PAGE_SIZE = 6
const SEARCH_DEBOUNCE_MS = 350

const parsePage = (value: string | null) => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

const parseTags = (value: string | null) =>
  value
    ?.split(',')
    .map((tag) => tag.trim())
    .filter(Boolean) ?? []

/**
 * `enabled: false` (a personal feed tab owns the page) sends no request and writes nothing to the
 * URL: the search debounce, the invalid-filter strip and the language-order page reset all stand
 * down, so the feed tab is the only code writing the query string.
 */
export const useBlogArchive = (
  pageSize: number = DEFAULT_PAGE_SIZE,
  { enabled = true }: { enabled?: boolean } = {},
) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '')
  const [posts, setPosts] = useState<BlogArchiveSummary[]>([])
  const [popularTags, setPopularTags] = useState<BlogArchiveTag[]>([])
  const [loading, setLoading] = useState(true)
  const [tagsLoading, setTagsLoading] = useState(true)
  const { priority } = useLanguagePriority()
  /** What the backend applied to the loaded list, for the divider. Never what was asked for. */
  const [applied, setApplied] = useState<{
    languagePriority?: LanguagePriority
    sort?: ArchiveSort
    /** The sort that was asked for when this list loaded, so a stale echo is never trusted. */
    requestedSort?: ArchiveSort
    /** The language filter that was asked for when this list loaded: the list is filtered by it, not by the URL now. */
    requestedLanguage?: string
    grouped: boolean
    page: number
  }>({ grouped: false, page: 1 })
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  /*
   * A failed request is not an empty archive. Without these the page drew its
   * "nothing matched that search" state over a network failure, told the reader
   * to try a broader phrase, and gave them no way to retry.
   */
  const [error, setError] = useState<string | null>(null)
  const [tagsError, setTagsError] = useState<string | null>(null)
  const [requestVersion, setRequestVersion] = useState(0)
  const [tagsRequestVersion, setTagsRequestVersion] = useState(0)
  /** The retry version whose tags arrived: coming back from a personal tab does not ask again. */
  const tagsLoadedFor = useRef<number | null>(null)

  const page = useMemo(() => parsePage(searchParams.get('page')), [searchParams])
  const query = useMemo(() => searchParams.get('q') ?? '', [searchParams])
  const tagsParam = searchParams.get('tags')
  const activeTags = useMemo(() => parseTags(tagsParam), [tagsParam])
  const { topic, language, sort, invalidKeys } = readArchiveFilters(searchParams)
  const invalidKeysText = invalidKeys.join(',')
  const hasInvalidFilters = invalidKeysText !== ''
  const hasActiveFilters = hasArchiveFilters({ q: query, tags: activeTags, topic, language })
  /** Search has no sort: with a keyword or a tag the order is relevance and `sort` is not sent. */
  const sortApplies = !query && activeTags.length === 0

  useEffect(() => {
    setSearchInput(query)
  }, [query])

  useEffect(() => {
    if (!enabled) return undefined
    const currentQuery = searchParams.get('q') ?? ''
    const trimmedInput = searchInput.trim()

    if (trimmedInput === currentQuery) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams)
      if (trimmedInput) {
        next.set('q', trimmedInput)
      } else {
        next.delete('q')
      }
      next.delete('page')
      setSearchParams(next, { replace: true })
    }, SEARCH_DEBOUNCE_MS)

    return () => window.clearTimeout(timeoutId)
  }, [enabled, searchInput, searchParams, setSearchParams])

  /*
   * A `language`, `sort` or `topic` the backend would refuse is dropped from the URL before any
   * request: the load below waits for the clean URL, so it asks once, without it.
   */
  useEffect(() => {
    if (!enabled || !hasInvalidFilters) return
    const next = new URLSearchParams(searchParams)
    for (const key of invalidKeysText.split(',')) next.delete(key)
    setSearchParams(next, { replace: true })
  }, [enabled, hasInvalidFilters, invalidKeysText, searchParams, setSearchParams])

  const resettingPage = useLanguageOrderPageReset(priority, page, () => {
    if (!enabled) return
    const next = new URLSearchParams(searchParams)
    next.delete('page')
    setSearchParams(next, { replace: true })
  })

  useEffect(() => {
    if (!enabled || resettingPage || hasInvalidFilters) return undefined

    let cancelled = false

    const loadPosts = async () => {
      try {
        setLoading(true)
        setError(null)
        const response = await getBlogService().getPublishedArchivePosts({
          q: query || undefined,
          tags: activeTags,
          topic,
          language,
          sort: sortApplies ? sort : undefined,
          page,
          limit: pageSize,
          languagePriority: priority,
        })

        if (cancelled) return

        setApplied({
          languagePriority: response.languagePriority,
          sort: response.sort,
          requestedSort: sortApplies ? sort : undefined,
          requestedLanguage: language,
          grouped: response.grouped === true,
          page: response.page,
        })
        setPosts(response.posts)
        setTotal(response.total)
        setTotalPages(Math.max(1, Math.ceil(response.total / pageSize)))
      } catch (error) {
        if (cancelled) return
        console.error('Failed to load blog archive posts:', error)
        setPosts([])
        setTotal(0)
        setTotalPages(1)
        setError('The blog archive could not load right now.')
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
  }, [
    activeTags,
    enabled,
    hasInvalidFilters,
    language,
    page,
    pageSize,
    priority,
    query,
    requestVersion,
    resettingPage,
    sort,
    sortApplies,
    topic,
  ])

  useEffect(() => {
    if (!enabled || tagsLoadedFor.current === tagsRequestVersion) return undefined
    let cancelled = false

    const loadPopularTags = async () => {
      try {
        setTagsLoading(true)
        setTagsError(null)
        const data = await getBlogService().getPopularTags()
        if (!cancelled) {
          setPopularTags(data)
          tagsLoadedFor.current = tagsRequestVersion
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load popular tags:', error)
          setPopularTags([])
          setTagsError('The tag list could not load right now.')
        }
      } finally {
        if (!cancelled) {
          setTagsLoading(false)
        }
      }
    }

    void loadPopularTags()

    return () => {
      cancelled = true
    }
  }, [enabled, tagsRequestVersion])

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

  const toggleTag = (tagName: string) => {
    const next = new URLSearchParams(searchParams)
    const normalized = tagName.trim().toLowerCase()
    const exists = activeTags.includes(normalized)
    const nextTags = exists
      ? activeTags.filter((tag) => tag !== normalized)
      : [...activeTags, normalized]

    if (nextTags.length > 0) {
      next.set('tags', nextTags.join(','))
    } else {
      next.delete('tags')
    }

    next.delete('page')
    setSearchParams(next)
  }

  const clearQuery = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('q')
    next.delete('page')
    setSearchParams(next)
  }

  const removeTag = (tagName: string) => {
    const next = new URLSearchParams(searchParams)
    const nextTags = activeTags.filter((tag) => tag !== tagName)

    if (nextTags.length > 0) {
      next.set('tags', nextTags.join(','))
    } else {
      next.delete('tags')
    }

    next.delete('page')
    setSearchParams(next)
  }

  const setFilter = (key: ArchiveFilterKey, value: string | undefined) =>
    setSearchParams(writeArchiveFilter(searchParams, key, value))

  const setTopic = (value: string | undefined) => setFilter('topic', value)
  const setLanguage = (value: string | undefined) => setFilter('language', value)
  const setSort = (value: string | undefined) => setFilter('sort', value)

  /** The remove button of a topic or language chip. */
  const removeFacet = (id: string) => {
    if (id === 'topic' || id === 'language') setFilter(id, undefined)
  }

  const clearAllFilters = () => {
    const next = removeArchiveFilters(searchParams, ['topic', 'language', 'sort'])
    next.delete('q')
    next.delete('tags')
    setSearchParams(next)
  }

  const languageDivider = useMemo(
    () =>
      languageDividerPlacement({
        posts,
        echo: applied.languagePriority,
        grouped: applied.grouped,
        languageFiltered: Boolean(applied.requestedLanguage),
        page: applied.page,
      }),
    [applied, posts],
  )

  const retry = () => setRequestVersion((value) => value + 1)
  const retryTags = () => setTagsRequestVersion((value) => value + 1)

  return {
    searchInput,
    setSearchInput,
    query,
    posts,
    popularTags,
    loading,
    tagsLoading,
    error,
    tagsError,
    page,
    totalPages,
    total,
    activeTags,
    hasActiveFilters,
    topic,
    language,
    sort,
    /** The sort the backend applied to the loaded list, when it said. */
    appliedSort:
      applied.requestedSort === (sortApplies ? sort : undefined) ? applied.sort : undefined,
    sortApplies,
    languageDivider,
    setTopic,
    setLanguage,
    setSort,
    removeFacet,
    setPage,
    toggleTag,
    clearQuery,
    removeTag,
    clearAllFilters,
    retry,
    retryTags,
  }
}

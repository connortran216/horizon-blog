import { isTopicSlug, normalizePostLanguage } from '../../core'
import type { ArchiveSort, PostLanguage } from '../../core/types/blog.types'
import type { FilterFacet } from '../../design-system'

export type ArchiveFilterKey = 'topic' | 'language' | 'sort'

export const DEFAULT_ARCHIVE_SORT: ArchiveSort = 'latest'

export interface ArchiveFilters {
  topic?: string
  language?: PostLanguage
  sort: ArchiveSort
  /** Keys present in the URL with a value that is not allowed. They are dropped, never sent. */
  invalidKeys: ArchiveFilterKey[]
}

const isArchiveSort = (value: unknown): value is ArchiveSort =>
  value === 'latest' || value === 'most_read'

/**
 * The /blog filters held in the URL. A value outside its set (including an empty one) is reported
 * in `invalidKeys` and left out of the result, so nothing downstream can send it: the backend
 * answers 400 to a bad `language` or `sort`, and reads a bad `topic` as a filter that matches nothing.
 */
export const readArchiveFilters = (searchParams: URLSearchParams): ArchiveFilters => {
  const invalidKeys: ArchiveFilterKey[] = []
  const filters: ArchiveFilters = { sort: DEFAULT_ARCHIVE_SORT, invalidKeys }

  const topic = searchParams.get('topic')
  if (topic !== null) {
    if (isTopicSlug(topic)) filters.topic = topic
    else invalidKeys.push('topic')
  }

  const language = searchParams.get('language')
  if (language !== null) {
    const normalized =
      language === 'en' || language === 'vi' ? normalizePostLanguage(language) : null
    if (normalized) filters.language = normalized
    else invalidKeys.push('language')
  }

  const sort = searchParams.get('sort')
  if (sort !== null) {
    if (isArchiveSort(sort)) filters.sort = sort
    else invalidKeys.push('sort')
  }

  return filters
}

/**
 * A copy of the query with one filter set. A default (no value, or `latest`) is removed rather than
 * written, a value that is not allowed is never written, and `page` is cleared: a filter changes
 * which blogs are on which page.
 */
export const writeArchiveFilter = (
  searchParams: URLSearchParams,
  key: ArchiveFilterKey,
  value: string | undefined,
): URLSearchParams => {
  const next = new URLSearchParams(searchParams)
  const allowed =
    value !== undefined &&
    ((key === 'topic' && isTopicSlug(value)) ||
      (key === 'language' && (value === 'en' || value === 'vi')) ||
      (key === 'sort' && isArchiveSort(value) && value !== DEFAULT_ARCHIVE_SORT))

  if (allowed) next.set(key, value)
  else next.delete(key)
  next.delete('page')
  return next
}

/** A copy of the query without the given filter keys (and without `page`). */
export const removeArchiveFilters = (
  searchParams: URLSearchParams,
  keys: readonly ArchiveFilterKey[],
): URLSearchParams => {
  const next = new URLSearchParams(searchParams)
  for (const key of keys) next.delete(key)
  next.delete('page')
  return next
}

/** True when a search, a tag, a topic or a language narrows the archive. Sort is not a filter. */
export const hasArchiveFilters = ({
  q,
  tags,
  topic,
  language,
}: {
  q?: string
  tags?: readonly string[]
  topic?: string
  language?: PostLanguage
}): boolean => Boolean(q || (tags && tags.length > 0) || topic || language)

/** The Series shelf shows only on page 1 of the plain, default-sorted archive. */
export const showsSeriesShelf = ({
  page,
  q,
  tags,
  topic,
  language,
  sort,
  searchInput,
}: {
  page: number
  q?: string
  tags?: readonly string[]
  topic?: string
  language?: PostLanguage
  sort: ArchiveSort
  searchInput: string
}): boolean =>
  page === 1 &&
  !hasArchiveFilters({ q, tags, topic, language }) &&
  sort === DEFAULT_ARCHIVE_SORT &&
  searchInput.trim() === ''

/**
 * The topic and language facets as bare state, enough for `hasActiveFilters` and
 * `noResultsNextAction` to know whether either narrows the list. The select options live in the toolbar.
 */
export const archiveFacetState = ({
  topic,
  language,
}: {
  topic?: string
  language?: PostLanguage
}): FilterFacet[] => [
  { id: 'topic', label: 'Topic', value: topic ?? '', options: [{ value: '', label: 'Any topic' }] },
  {
    id: 'language',
    label: 'Language',
    value: language ?? '',
    options: [{ value: '', label: 'Any language' }],
  },
]

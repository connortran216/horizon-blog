/**
 * Search, tags, topic, language, sort and the filters currently in force.
 *
 * The design system's `FilterBar` owns all of them, so this component is the
 * adapter between it and `useBlogArchive`: the bar is fully controlled and
 * holds no state, which is exactly what the archive needs - its filters live in
 * the query string, so the back button lands the reader on the filters they
 * left.
 *
 * The search field's value is the debounced local input rather than the
 * committed query, so typing stays responsive; the request still waits for the
 * hook's debounce.
 *
 * Topic and Language are filters ("English only"); the reader's "Language order"
 * is not - it orders the lists. Their wording is deliberately different.
 */

import { useMemo, type ReactNode } from 'react'

import { FilterBar, type FilterFacet } from '../../../design-system'
import type { TopicLink } from '../../topics/topics.presentation'
import { BlogArchiveTag } from '../blog.types'
import { useAppliedTopicName } from '../useAppliedTopicName'

const ANY_TOPIC = 'Any topic'

const LANGUAGE_OPTIONS = [
  { value: '', label: 'Any language' },
  { value: 'en', label: 'English only' },
  { value: 'vi', label: 'Vietnamese only' },
] as const

const SORT_OPTIONS = [
  // Not "Latest": that is the name of the feed tab two rows up, and this is an order, not a feed.
  { value: 'latest', label: 'Newest first' },
  { value: 'most_read', label: 'Most read' },
] as const

export const SORT_DISABLED_HINT = 'Sorted by relevance'

interface BlogFilterToolbarProps {
  popularTags: BlogArchiveTag[]
  activeTags: string[]
  searchInput: string
  onSearchChange: (value: string) => void
  loading: boolean
  /** Why the tag list could not be loaded. The chips are replaced, not hidden. */
  tagsError?: string | null
  onRetryTags?: () => void
  onToggleTag: (tagName: string) => void
  onClearQuery: () => void
  onRemoveTag: (tagName: string) => void
  onClearAll: () => void
  /** The topics with blogs, in the API's order. Empty while loading or after a failure. */
  topics?: readonly TopicLink[]
  /** Whether the topic list has answered. The applied slug is looked up only after it has. */
  topicsSettled?: boolean
  topic?: string
  language?: string
  sort?: string
  /** False while a search or tag filter is active: the sort select is disabled with its hint. */
  sortApplies?: boolean
  onTopicChange?: (slug: string | undefined) => void
  onLanguageChange?: (language: string | undefined) => void
  onSortChange?: (sort: string) => void
  onRemoveFacet?: (id: string) => void
  /** The result count line, when the page has one. */
  summary?: ReactNode
}

const BlogFilterToolbar = ({
  popularTags,
  activeTags,
  searchInput,
  onSearchChange,
  loading,
  tagsError = null,
  onRetryTags,
  onToggleTag,
  onClearQuery,
  onRemoveTag,
  onClearAll,
  topics = [],
  topicsSettled = true,
  topic,
  language,
  sort = 'latest',
  sortApplies = true,
  onTopicChange,
  onLanguageChange,
  onSortChange,
  onRemoveFacet,
  summary,
}: BlogFilterToolbarProps) => {
  const offered = topic ? topics.find((item) => item.slug === topic) : undefined
  const appliedName = useAppliedTopicName(topic, topic !== undefined && topicsSettled && !offered)
  const topicName = offered?.name ?? appliedName

  const facets = useMemo<FilterFacet[]>(() => {
    const topicOptions = [
      { value: '', label: ANY_TOPIC },
      ...topics.map((item) => ({ value: item.slug, label: item.name })),
    ]
    // A valid slug that is not offered (hidden, empty, unknown) stays selectable and named.
    if (topic && !offered) topicOptions.push({ value: topic, label: topicName ?? topic })

    return [
      {
        id: 'topic',
        label: 'Filter by topic',
        value: topic ?? '',
        options: topicOptions,
        chipLabel: topic ? `Topic: ${topicName ?? topic}` : undefined,
        removeLabel: topic ? `Remove the ${topicName ?? topic} topic filter` : undefined,
      },
      {
        id: 'language',
        label: 'Filter by language',
        value: language ?? '',
        options: LANGUAGE_OPTIONS,
        chipLabel: language
          ? `Language: ${LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? language}`
          : undefined,
        removeLabel: 'Remove the language filter',
      },
    ]
  }, [language, offered, topic, topicName, topics])

  return (
    <FilterBar
      state={{ query: searchInput, selectedTags: activeTags }}
      tags={popularTags.map((tag) => ({
        id: String(tag.id),
        name: tag.name,
        count: tag.usage_count,
      }))}
      isLoading={loading}
      error={tagsError}
      onRetry={onRetryTags}
      onQueryChange={onSearchChange}
      onToggleTag={onToggleTag}
      onRemoveTag={onRemoveTag}
      onClearQuery={onClearQuery}
      onClearAll={onClearAll}
      searchLabel="Search blogs"
      searchPlaceholder="Search blogs and tags"
      facets={facets}
      onFacetChange={(id, value) => {
        if (id === 'topic') onTopicChange?.(value || undefined)
        else if (id === 'language') onLanguageChange?.(value || undefined)
      }}
      onRemoveFacet={onRemoveFacet}
      sortOptions={SORT_OPTIONS}
      sortValue={sort}
      onSortChange={onSortChange}
      sortDisabledHint={sortApplies ? undefined : SORT_DISABLED_HINT}
      summary={summary}
    />
  )
}

export default BlogFilterToolbar

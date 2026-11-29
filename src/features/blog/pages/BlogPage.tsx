/**
 * The blog archive.
 *
 * Composition over `useBlogArchive`, which still owns the query string, the
 * debounce, the paging and the two requests. Nothing about search, filtering or
 * pagination behaviour moved; what moved is who draws it.
 *
 * The four async states are now distinct. Loading is content-shaped skeletons,
 * a failed request is an error with a retry, no results is an empty state that
 * names the next valid action, and results are results - where a failed request
 * used to render the same "nothing matched that search" panel as an empty one.
 */

import {
  Button,
  ContentContainer,
  EmptyState,
  Section,
  Stack,
  Text,
  filterResultSummary,
  noResultsNextAction,
} from '../../../design-system'
import BlogArchiveHero from '../components/BlogArchiveHero'
import BlogFilterToolbar from '../components/BlogFilterToolbar'
import BlogResultsList from '../components/BlogResultsList'
import { archiveFacetState, showsSeriesShelf } from '../blogArchiveQuery.logic'
import { useBlogArchive } from '../useBlogArchive'
import SeriesShelf from '../../series/components/SeriesShelf'
import TopicRow from '../../topics/components/TopicRow'
import { usePublicTopicsState } from '../../topics/usePublicTopics'

/*
 * Ten: the featured story, then three full rows of three. Nine left the last
 * row one card short.
 */
const PAGE_SIZE = 10
const LATEST_EYEBROW = 'Latest blogs'
const MOST_READ_EYEBROW = 'Most read'
const SEARCH_EYEBROW = 'Search results'
const MOST_READ_FALLBACK_NOTICE =
  "Most read isn't available right now, so the newest blogs come first."

const BlogPage = () => {
  const {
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
    total,
    activeTags,
    hasActiveFilters,
    topic,
    language,
    sort,
    appliedSort,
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
  } = useBlogArchive(PAGE_SIZE)

  const { topics, settled: topicsSettled } = usePublicTopicsState()

  const filterState = { query, selectedTags: activeTags }
  const facetState = archiveFacetState({ topic, language })
  const hasSearchOrTags = Boolean(query || activeTags.length > 0)
  const resultsHeading = hasSearchOrTags
    ? 'Search results'
    : hasActiveFilters
      ? 'Filtered blogs'
      : 'Blogs worth reading next'
  /* The sort the backend APPLIED, not the one asked for: a ranking that is not there says `latest`. */
  const resultsEyebrow = query
    ? SEARCH_EYEBROW
    : sortApplies && appliedSort === 'most_read'
      ? MOST_READ_EYEBROW
      : LATEST_EYEBROW
  const mostReadFellBack =
    sortApplies && !loading && !error && sort === 'most_read' && appliedSort === 'latest'
  const resultSummary = filterResultSummary(filterState, total, loading)

  return (
    <ContentContainer>
      <Section>
        <Stack gap={12}>
          <BlogArchiveHero />

          {/* Links to topic pages, not a filter; renders nothing until topics arrive. */}
          <TopicRow topics={topics} />

          <BlogFilterToolbar
            popularTags={popularTags}
            activeTags={activeTags}
            searchInput={searchInput}
            onSearchChange={setSearchInput}
            loading={tagsLoading}
            tagsError={tagsError}
            onRetryTags={retryTags}
            onToggleTag={toggleTag}
            onClearQuery={clearQuery}
            onRemoveTag={removeTag}
            onClearAll={clearAllFilters}
            topics={topics}
            topicsSettled={topicsSettled}
            topic={topic}
            language={language}
            sort={sort}
            sortApplies={sortApplies}
            onTopicChange={setTopic}
            onLanguageChange={setLanguage}
            onSortChange={setSort}
            onRemoveFacet={removeFacet}
            summary={
              resultSummary ? (
                <Text as="p" recipe="metadata" aria-live="polite">
                  {resultSummary}
                </Text>
              ) : null
            }
          />

          {showsSeriesShelf({
            page,
            q: query,
            tags: activeTags,
            topic,
            language,
            sort,
            searchInput,
          }) ? (
            <SeriesShelf compact />
          ) : null}

          {mostReadFellBack ? (
            <Text as="p" recipe="metadata" role="status">
              {MOST_READ_FALLBACK_NOTICE}
            </Text>
          ) : null}

          <BlogResultsList
            posts={posts}
            total={total}
            page={page}
            pageSize={PAGE_SIZE}
            loading={loading}
            error={error}
            onRetry={retry}
            onPageChange={setPage}
            heading={resultsHeading}
            eyebrow={resultsEyebrow}
            languageDivider={languageDivider}
            emptyState={
              <EmptyState
                subject="blogs"
                nextAction={noResultsNextAction(filterState, facetState)}
                align="start"
              >
                {hasActiveFilters ? (
                  <Button tone="secondary" onClick={clearAllFilters}>
                    Clear all filters
                  </Button>
                ) : null}
              </EmptyState>
            }
          />
        </Stack>
      </Section>
    </ContentContainer>
  )
}

export default BlogPage

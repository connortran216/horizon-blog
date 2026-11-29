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
import { useBlogArchive } from '../useBlogArchive'
import SeriesShelf from '../../series/components/SeriesShelf'
import TopicRow from '../../topics/components/TopicRow'
import { usePublicTopics } from '../../topics/usePublicTopics'

/*
 * Ten: the featured story, then three full rows of three. Nine left the last
 * row one card short.
 */
const PAGE_SIZE = 10
const RESULTS_EYEBROW = 'Latest blogs'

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
    languageDivider,
    setPage,
    toggleTag,
    clearQuery,
    removeTag,
    clearAllFilters,
    retry,
    retryTags,
  } = useBlogArchive(PAGE_SIZE)

  const topics = usePublicTopics()

  const filterState = { query, selectedTags: activeTags }
  const resultsHeading = hasActiveFilters ? 'Search results' : 'Blogs worth reading next'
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
            summary={
              resultSummary ? (
                <Text as="p" recipe="metadata" aria-live="polite">
                  {resultSummary}
                </Text>
              ) : null
            }
          />

          {page === 1 && !hasActiveFilters && !searchInput.trim() ? <SeriesShelf compact /> : null}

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
            eyebrow={RESULTS_EYEBROW}
            languageDivider={languageDivider}
            emptyState={
              <EmptyState
                subject="blogs"
                nextAction={noResultsNextAction(filterState)}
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

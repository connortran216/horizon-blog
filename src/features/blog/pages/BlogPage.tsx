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

import { Box } from '@chakra-ui/react'
import { useEffect } from 'react'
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
import { languageDividerPlacement } from '../languageDivider.logic'
import { useBlogArchive } from '../useBlogArchive'
import FeedTabs, { FeedPanel } from '../../feed/components/FeedTabs'
import {
  ChooseTopicsNotice,
  FeedEmptyState,
  FeedSignInPrompt,
} from '../../feed/components/FeedEmptyStates'
import { feedDividerInput, feedEmptyState, feedErrorCopy } from '../../feed/feedQuery.logic'
import { usePersonalFeed } from '../../feed/usePersonalFeed'
import { useFeedTab } from '../../feed/useFeedTab'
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
const FEED_EYEBROW = 'Your feed'
const FEED_HEADINGS = { 'for-you': 'For you', following: 'From writers you follow' } as const
const MOST_READ_FALLBACK_NOTICE =
  "Most read isn't available right now, so the newest blogs come first."

const BlogPage = () => {
  /*
   * A personal tab (For you, Following) owns the page: Latest's requests and URL writers stand
   * down, and the filters and the Series shelf, which the feeds do not take, are not drawn.
   */
  const tab = useFeedTab({ blogFilters: true })
  const personalTab = tab.feed === 'latest' ? null : tab.feed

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
  } = useBlogArchive(PAGE_SIZE, { enabled: tab.latestReady })

  const personal = usePersonalFeed({
    feed: personalTab,
    page,
    limit: PAGE_SIZE,
    enabled: tab.personalReady,
    onResetPage: tab.clearPage,
    viewerId: tab.viewerId,
  })
  const feedSignedOut = personal.error?.kind === 'signed-out'
  const { endSession } = tab
  useEffect(() => {
    if (feedSignedOut) endSession()
  }, [feedSignedOut, endSession])
  const feedAnswer = personal.data
  const feedPosts = feedAnswer?.posts ?? []
  const feedEmpty = personalTab
    ? feedEmptyState({
        feed: personalTab,
        personalized: feedAnswer?.personalized,
        hasFollows: feedAnswer?.hasFollows,
        total: feedAnswer?.total ?? 0,
      })
    : 'none'
  const feedDivider =
    personalTab && feedAnswer
      ? languageDividerPlacement(
          feedDividerInput({
            feed: personalTab,
            personalized: feedAnswer.personalized,
            echo: feedAnswer.languagePriority,
            posts: feedAnswer.posts,
            page: feedAnswer.page,
          }),
        )
      : ({ kind: 'none' } as const)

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

          {tab.showTabs ? <FeedTabs feed={tab.feed} onSelect={tab.select} /> : null}

          {tab.sessionEnded ? (
            <FeedSignInPrompt from={tab.sessionEnded.from} />
          ) : (
            <FeedPanel feed={tab.feed} active={tab.showTabs}>
              {personalTab ? (
                <Box>
                  <ChooseTopicsNotice
                    visible={
                      feedEmpty === 'choose-topics-notice' && !personal.loading && !personal.error
                    }
                    onSaved={personal.refetch}
                  />
                  {/* Same gap between the list and its pager as on Latest, where both are children of the page Stack. */}
                  <Stack gap={12}>
                    <BlogResultsList
                      posts={feedPosts}
                      total={feedAnswer?.total ?? 0}
                      page={page}
                      pageSize={PAGE_SIZE}
                      loading={personal.loading}
                      error={personal.error ? feedErrorCopy(personal.error.kind) : null}
                      onRetry={personal.retry}
                      onPageChange={setPage}
                      heading={FEED_HEADINGS[personalTab]}
                      eyebrow={FEED_EYEBROW}
                      subject="this list"
                      languageDivider={feedDivider}
                      emptyState={
                        feedEmpty === 'no-follows' || feedEmpty === 'following-empty' ? (
                          <FeedEmptyState kind={feedEmpty} />
                        ) : feedAnswer && feedAnswer.total > 0 ? (
                          /* A page past the end (a stale link): the list exists, this page of it does not. */
                          <EmptyState
                            subject="blogs on this page"
                            nextAction="Go back to the first page to see this list."
                            align="start"
                          >
                            <Button tone="secondary" onClick={() => setPage(1)}>
                              Go to page 1
                            </Button>
                          </EmptyState>
                        ) : (
                          <EmptyState
                            subject="blogs"
                            nextAction="New writing appears here as it is published."
                            align="start"
                          />
                        )
                      }
                    />
                  </Stack>
                </Box>
              ) : (
                <>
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
                    statusNotice={mostReadFellBack ? MOST_READ_FALLBACK_NOTICE : ''}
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
                </>
              )}
            </FeedPanel>
          )}
        </Stack>
      </Section>
    </ContentContainer>
  )
}

export default BlogPage

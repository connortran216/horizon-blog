/**
 * The results block of a blog listing: skeletons while loading, an error with a
 * retry, the caller's empty state, or the featured story plus the card grid, and
 * the pager below.
 *
 * The /blog archive and the tag page both draw their posts here, and the topic
 * pages of E1 are meant to as well. It owns no data and no filters: the caller
 * passes one page of posts and what to do on retry and on a page change.
 */

import { useRef, type ReactNode } from 'react'
import { Box } from '@chakra-ui/react'
import { AnimatePresence, LayoutGroup } from 'framer-motion'

import {
  ErrorState,
  Eyebrow,
  Grid,
  Heading,
  LayoutTransition,
  Pagination,
  RetryAction,
  Reveal,
  Skeleton,
  Stack,
  Text,
  durationSeconds,
  hierarchyContext,
  standardEase,
  useMotionPolicy,
} from '../../../design-system'
import type { BlogArchiveSummary } from '../blog.types'
import EditorialCard from './EditorialCard'
import FeaturedStory from './FeaturedStory'
import { LanguageDivider, LanguageNotice } from './LanguageDivider'
import type { LanguageDividerPlacement } from '../languageDivider.logic'

const GRID_COLUMNS = 3

interface BlogResultsListProps {
  posts: BlogArchiveSummary[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  error: string | null
  onRetry: () => void
  onPageChange: (page: number) => void
  /** The section heading above the results. */
  heading: string
  /** The small label above the heading. */
  eyebrow: string
  /** Shown when the page has no posts and no error. */
  emptyState: ReactNode
  /** What the list is, for the skeleton and the retry copy. */
  subject?: string
  /** Leave the topic kicker off every card - a topic's own page. */
  withTopic?: boolean
  /** Where the language divider or notice goes, from `languageDividerPlacement`. */
  languageDivider?: LanguageDividerPlacement
  /**
   * A one-line status for the caller (the most-read fallback). Pass `''` when there is nothing to
   * say: the live region stays mounted and only its text changes. Omit it for no region at all.
   */
  statusNotice?: string
}

const BlogResultsList = ({
  posts,
  total,
  page,
  pageSize,
  loading,
  error,
  onRetry,
  onPageChange,
  heading,
  eyebrow,
  emptyState,
  subject = 'the blog archive',
  withTopic = true,
  languageDivider,
  statusNotice,
}: BlogResultsListProps) => {
  const motionPolicy = useMotionPolicy()
  /*
   * The block the pager pages, not the list inside it. This wrapper survives
   * the swap between skeletons, error, empty and results, so it is still there
   * to be scrolled to and focused when `Pagination` moves the reader.
   */
  const resultsRef = useRef<HTMLDivElement>(null)

  const featuredPost = posts[0]
  /*
   * Filtered by id rather than trusting position alone: the cover transition
   * (`horizon-blog-y2e.4.2`) gives the featured cover and every card cover a
   * `view-transition-name` derived from the post id, and two elements on one
   * page sharing that name is a real bug the browser cannot recover from
   * gracefully. `slice(1)` already keeps the featured post out of the grid
   * today; this makes that guarantee resilient to a future change in how
   * `posts` is built rather than just to today's shape of it.
   */
  const remainingPosts = posts.slice(1).filter((post) => post.id !== featuredPost?.id)
  /*
   * The divider sits before the post at `languageDivider.index`: before the featured story (0),
   * between it and the grid (1), or between two grids that split the remaining cards (2+).
   */
  const dividerIndex = languageDivider?.kind === 'divider' ? languageDivider.index : -1
  const dividerLanguage = languageDivider?.kind === 'divider' ? languageDivider.language : 'en'
  const splitAt = Math.max(0, dividerIndex - 1)
  const gridGroups: BlogArchiveSummary[][] =
    dividerIndex >= 2
      ? [remainingPosts.slice(0, splitAt), remainingPosts.slice(splitAt)]
      : [remainingPosts]
  const sectionLabels = hierarchyContext(eyebrow, heading)
  const reflowTransition = {
    duration: durationSeconds('layout', motionPolicy),
    ease: standardEase,
  }
  const reflowScale = motionPolicy.translation ? 0.97 : 1
  const columnBeat = durationSeconds('tick', motionPolicy) * 2
  const failedAction = `load ${subject}`

  return (
    <>
      <Box ref={resultsRef} minW={0}>
        {/* Live regions stay mounted through loading and errors, so a change in text is announced. */}
        <LanguageNotice
          language={
            !loading && !error && posts.length > 0 && languageDivider?.kind === 'notice'
              ? languageDivider.language
              : undefined
          }
        />
        {statusNotice === undefined ? null : (
          <Text as="p" recipe="metadata" role="status" mb={statusNotice ? 6 : 0}>
            {statusNotice}
          </Text>
        )}
        {loading ? (
          <Grid columns={GRID_COLUMNS} gap={8}>
            {Array.from({ length: pageSize }, (_unused, index) => (
              <Skeleton
                key={`blog-skeleton-${index}`}
                shape={{ shape: 'media', aspectRatio: '16 / 9' }}
                label={index === 0 ? subject : undefined}
              />
            ))}
          </Grid>
        ) : error ? (
          <ErrorState failedAction={failedAction} detail={error} align="start">
            <RetryAction failedAction={failedAction} onRetry={onRetry} />
          </ErrorState>
        ) : posts.length === 0 ? (
          emptyState
        ) : (
          <LayoutGroup id="blog-editorial-reflow">
            <Stack as="section" gap={8} aria-labelledby="blog-results-heading">
              <Stack gap={2}>
                <Eyebrow as="p">{eyebrow}</Eyebrow>
                <Heading id="blog-results-heading" as="h2" recipe="sectionTitle">
                  {heading}
                </Heading>
              </Stack>

              {dividerIndex === 0 ? <LanguageDivider language={dividerLanguage} /> : null}

              <AnimatePresence mode="popLayout" initial={false}>
                {featuredPost ? (
                  <LayoutTransition
                    key={featuredPost.id}
                    layoutGroupId={`blog-result-${featuredPost.id}`}
                    data-blog-result={featuredPost.id}
                    data-blog-result-kind="featured"
                    initial={{ opacity: 0, scale: reflowScale }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: reflowScale }}
                    transition={reflowTransition}
                  >
                    <FeaturedStory
                      post={featuredPost}
                      sectionLabels={sectionLabels}
                      withTopic={withTopic}
                    />
                  </LayoutTransition>
                ) : null}
              </AnimatePresence>

              {dividerIndex === 1 ? <LanguageDivider language={dividerLanguage} /> : null}

              {gridGroups.map((group, groupIndex) =>
                group.length > 0 ? (
                  <Stack key={`blog-grid-${groupIndex}`} gap={8}>
                    {groupIndex === 1 ? <LanguageDivider language={dividerLanguage} /> : null}
                    <Grid columns={GRID_COLUMNS} gap={8}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        {group.map((post, index) => (
                          <LayoutTransition
                            key={post.id}
                            layoutGroupId={`blog-result-${post.id}`}
                            data-blog-result={post.id}
                            data-blog-result-kind="card"
                            initial={{ opacity: 0, scale: reflowScale }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: reflowScale }}
                            transition={reflowTransition}
                            style={{ height: '100%' }}
                          >
                            {/*
                              Each row arrives left to right as it scrolls into
                              view - two ticks between neighbours - rather than
                              the whole archive landing at once.
                            */}
                            <Reveal
                              duration="reveal"
                              delay={(index % GRID_COLUMNS) * columnBeat}
                              style={{ height: '100%' }}
                            >
                              <EditorialCard
                                post={post}
                                sectionLabels={sectionLabels}
                                withTopic={withTopic}
                              />
                            </Reveal>
                          </LayoutTransition>
                        ))}
                      </AnimatePresence>
                    </Grid>
                  </Stack>
                ) : null,
              )}
            </Stack>
          </LayoutGroup>
        )}
      </Box>

      {loading || error ? null : (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={total}
          onPageChange={onPageChange}
          regionRef={resultsRef}
          label="Blog pagination"
        />
      )}
    </>
  )
}

export default BlogResultsList

/**
 * A topic's landing page: `/topics/:topic` names the topic, says who writes in it
 * and lists its published blogs.
 *
 * Built like the tag page. The hero is the Dawn header every public page uses and
 * the results are `BlogResultsList`, the same featured story, cards and pager
 * `/blog` draws, with the topic kicker left off because every card shares it.
 */

import {
  ActionLink,
  ContentContainer,
  EmptyState,
  ErrorState,
  Eyebrow,
  Heading,
  RetryAction,
  Section,
  Skeleton,
  SignalLine,
  SignalRoute,
  SignalTarget,
  Stack,
  Text,
  pluralise,
} from '../../../design-system'
import BlogResultsList from '../../blog/components/BlogResultsList'
import TopicAuthors from '../components/TopicAuthors'
import { useTopicArchive } from '../useTopicArchive'

const PAGE_SIZE = 10
const RESULTS_EYEBROW = 'Latest blogs'

const BrowseAllBlogs = () => (
  <ActionLink to="/blog" underline="hover" color="action.primary" fontWeight="semibold" standalone>
    Browse all blogs
  </ActionLink>
)

const TopicPage = () => {
  const {
    topic,
    unknown,
    posts,
    total,
    page,
    topicLoading,
    listLoading,
    error,
    listError,
    languageDivider,
    setPage,
    retryTopic,
    retryList,
  } = useTopicArchive(PAGE_SIZE)

  const name = topic?.name ?? ''
  const hasCount = !listLoading && !listError && total > 0

  if (unknown) {
    return (
      <ContentContainer>
        <Section>
          <Stack gap={12}>
            <SignalRoute as="header" pace="order" trigger="mount">
              <Stack gap={4} maxW="4xl">
                <SignalTarget>
                  <Eyebrow as="p">Topic</Eyebrow>
                </SignalTarget>
                <Heading as="h1" recipe="display">
                  We couldn&apos;t find that topic
                </Heading>
                <Text as="p" recipe="prose">
                  It may have been renamed, or the address has a typo.
                </Text>
              </Stack>
              <SignalLine mt={8} />
            </SignalRoute>
            <BrowseAllBlogs />
          </Stack>
        </Section>
      </ContentContainer>
    )
  }

  if (error) {
    return (
      <ContentContainer>
        <Section>
          <ErrorState failedAction="load this topic" detail={error} align="start">
            <RetryAction failedAction="load this topic" onRetry={retryTopic} />
          </ErrorState>
        </Section>
      </ContentContainer>
    )
  }

  return (
    <ContentContainer>
      <Section>
        <Stack gap={12}>
          <SignalRoute as="header" pace="order" trigger="mount">
            <Stack gap={4} maxW="4xl">
              <SignalTarget>
                <Eyebrow as="p">Topic</Eyebrow>
              </SignalTarget>

              {topicLoading || !topic ? (
                <Skeleton shape={{ shape: 'text', textStyle: 'display' }} label="this topic" />
              ) : (
                <Heading as="h1" recipe="display">
                  {topic.name}
                </Heading>
              )}

              {topic?.description ? (
                <Text as="p" recipe="prose">
                  {topic.description}
                </Text>
              ) : null}

              {hasCount ? (
                <Text as="p" recipe="prose" aria-live="polite">
                  {pluralise(total, 'blog')}
                </Text>
              ) : null}
            </Stack>

            <SignalLine mt={8} />
          </SignalRoute>

          {topic ? <TopicAuthors authors={topic.topAuthors} topicName={name} /> : null}

          <BlogResultsList
            posts={posts}
            total={total}
            page={page}
            pageSize={PAGE_SIZE}
            loading={listLoading}
            error={listError}
            onRetry={retryList}
            onPageChange={setPage}
            heading={`Blogs in ${name}`}
            eyebrow={RESULTS_EYEBROW}
            languageDivider={languageDivider}
            subject="the blogs in this topic"
            withTopic={false}
            emptyState={
              <EmptyState
                subject="blogs"
                nextAction="Nothing has been published in this topic yet. Keep browsing the latest writing across Horizon."
                align="start"
              >
                <BrowseAllBlogs />
              </EmptyState>
            }
          />
        </Stack>
      </Section>
    </ContentContainer>
  )
}

export default TopicPage

/**
 * What the navbar search shows under the field: the grouped results or one of the quiet
 * states, and nothing at all until there is a query to run. Results are plain lists of ordinary links under `h2` group headings; the live
 * announcement lives in `SearchPanel`, so nothing here is itself a live region.
 *
 * Only the fields the API returned are drawn. A blog's language and topic appear only when known.
 * Every link is a 44px target, and any followed link tells the panel (`onDone`) so it can close.
 */

import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { Box, Flex } from '@chakra-ui/react'

import { toPublicPostPath, type BlogPostSummary } from '../../../core'
import { languageName } from '../../../core/utils/language-priority'
import {
  ActionLink,
  AuthorIdentity,
  RetryAction,
  Stack,
  Text,
  pluralise,
} from '../../../design-system'
import { reducedMotionQuery, space, transitionFor } from '../../../theme/tokens'
import { fullSearchPath, SEARCH_RETRY_AFTER_DEFAULT_MS, type SearchStatus } from '../search.logic'
import type { SearchAuthor, SearchTopic, SiteSearchResult } from '../search.types'

interface SearchResultsProps {
  status: SearchStatus
  result: SiteSearchResult | null
  /** The query the result (or the empty line) belongs to. */
  query: string
  /** How long a 429 asks the reader to wait before "Try again" is allowed. */
  retryAfterMs?: number
  onRetry: () => void
  onDone: () => void
}

const Group = ({
  heading,
  footer,
  children,
}: {
  heading: string
  footer?: ReactNode
  children: ReactNode
}) => (
  <Box as="section">
    <Text
      as="h2"
      recipe="metadata"
      textTransform="uppercase"
      letterSpacing="wider"
      color="text.muted"
      mb={space[1]}
    >
      {heading}
    </Text>
    <Box as="ul" listStyleType="none" m={0} p={0}>
      {children}
    </Box>
    {footer}
  </Box>
)

/* A row answers the pointer and the arrow keys the same way, so the eye can follow either. */
const Row = ({ children }: { children: ReactNode }) => (
  <Box
    as="li"
    py={space[2]}
    px={space[3]}
    mx={`-${space[3]}`}
    borderRadius="control"
    transition={transitionFor('background-color', 'fast')}
    _hover={{ bg: 'action.subtle' }}
    /*
     * The row carries the focus mark for the link inside it, so the arrow keys light the same
     * shape the pointer does instead of boxing the title alone.
     */
    _focusWithin={{ bg: 'action.subtle', outline: '2px solid', outlineColor: 'action.primary' }}
    sx={{ '& a:focus-visible': { outline: 'none', boxShadow: 'none' } }}
  >
    {children}
  </Box>
)

const postMeta = (post: BlogPostSummary): string =>
  [post.author.username, post.language ? languageName(post.language) : null, post.topic?.name]
    .filter((part): part is string => Boolean(part))
    .join(' · ')

const PostRow = ({ post }: { post: BlogPostSummary }) => (
  <Row>
    <ActionLink to={toPublicPostPath(post.id)} standalone underline="hover" color="text.primary">
      {post.title}
    </ActionLink>
    <Text as="p" recipe="metadata">
      {postMeta(post)}
    </Text>
  </Row>
)

const AuthorRow = ({ author }: { author: SearchAuthor }) => (
  <Row>
    <Flex align="center" justify="space-between" gap={space[3]} wrap="wrap">
      <ActionLink to={author.href} standalone underline="hover" minW={0}>
        <AuthorIdentity
          size="md"
          author={{ name: author.name, avatarUrl: author.avatarUrl ?? null }}
        />
      </ActionLink>
      <Text as="span" recipe="metadata">
        {pluralise(author.postCount, 'blog')}
      </Text>
    </Flex>
  </Row>
)

const TopicRow = ({ topic }: { topic: SearchTopic }) => (
  <Row>
    <Flex align="center" justify="space-between" gap={space[3]} wrap="wrap">
      <ActionLink to={topic.href} standalone underline="hover" minW={0}>
        {topic.name}
      </ActionLink>
      <Text as="span" recipe="metadata">
        {pluralise(topic.postCount, 'blog')}
      </Text>
    </Flex>
  </Row>
)

/** The 429 state: no automatic retry, and "Try again" only once the server's delay has passed. */
const RateLimited = ({ waitMs, onRetry }: { waitMs: number; onRetry: () => void }) => {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), waitMs)
    return () => clearTimeout(timer)
  }, [waitMs])

  return (
    <Stack gap={3} align="start">
      <Text as="p" recipe="body">
        Too many searches in a short time. Wait a moment, then try again.
      </Text>
      <RetryAction
        failedAction="search"
        label="Try again"
        // aria-label is the visible text on purpose (WCAG label-in-name): RetryAction would
        // otherwise make the accessible name the longer "Try to search again".
        aria-label="Try again"
        isDisabled={!ready}
        onRetry={onRetry}
      />
    </Stack>
  )
}

const SearchResults = ({
  status,
  result,
  query,
  retryAfterMs = SEARCH_RETRY_AFTER_DEFAULT_MS,
  onRetry,
  onDone,
}: SearchResultsProps) => {
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    // Cmd/Ctrl/Shift/Alt or a non-primary button opens the link elsewhere: the panel stays as it is.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return
    if ((event.target as HTMLElement).closest('a')) onDone()
  }

  if (status === 'hint') return null

  if (status === 'rate-limited') {
    return <RateLimited waitMs={retryAfterMs} onRetry={onRetry} />
  }

  if (status === 'error') {
    return (
      <Stack gap={3} align="start">
        <Text as="p" recipe="body">
          Search isn&apos;t available right now.
        </Text>
        <RetryAction
          failedAction="search"
          label="Try again"
          // aria-label is the visible text on purpose (WCAG label-in-name): RetryAction would
          // otherwise make the accessible name the longer "Try to search again".
          aria-label="Try again"
          onRetry={onRetry}
        />
      </Stack>
    )
  }

  if (status === 'empty') {
    return (
      <Stack gap={2} align="start" onClick={handleClick}>
        <Text as="p" recipe="body">
          {`Nothing matches "${query}".`}
        </Text>
        <ActionLink to={fullSearchPath(query)} standalone>
          {`Search all blogs for "${query}"`}
        </ActionLink>
      </Stack>
    )
  }

  const loading = status === 'loading'
  const groups = result

  return (
    <Box
      aria-busy={loading}
      minH={loading && !groups ? space[16] : undefined}
      opacity={loading ? 0.6 : 1}
      transition={transitionFor('opacity', 'fast')}
      sx={{ [`@media ${reducedMotionQuery}`]: { transition: 'none' } }}
      onClick={handleClick}
    >
      {loading ? (
        <Text as="p" recipe="metadata" mb={groups ? space[2] : 0}>
          Searching...
        </Text>
      ) : null}
      {groups ? (
        <Stack
          gap={3}
          /*
           * The first result is what Enter opens from the field, so it is marked until the reader
           * moves into the list with the arrow keys or Tab.
           */
          sx={
            loading
              ? undefined
              : {
                  '&:not(:focus-within) > section:first-of-type li:first-of-type': {
                    bg: 'action.subtle',
                  },
                }
          }
        >
          {groups.posts.length > 0 ? (
            <Group
              heading="Blogs"
              footer={
                // Hidden while loading: `query` is still the previous query's until the answer lands.
                groups.postTotal > groups.posts.length && !loading ? (
                  <ActionLink to={fullSearchPath(query)} standalone>
                    {`See all ${groups.postTotal} blogs for "${query}"`}
                  </ActionLink>
                ) : null
              }
            >
              {groups.posts.map((post) => (
                <PostRow key={post.id} post={post} />
              ))}
            </Group>
          ) : null}
          {groups.authors.length > 0 ? (
            <Group heading="Authors">
              {groups.authors.map((author) => (
                <AuthorRow key={author.id} author={author} />
              ))}
            </Group>
          ) : null}
          {groups.topics.length > 0 ? (
            <Group heading="Topics">
              {groups.topics.map((topic) => (
                <TopicRow key={topic.slug} topic={topic} />
              ))}
            </Group>
          ) : null}
        </Stack>
      ) : null}
    </Box>
  )
}

export default SearchResults

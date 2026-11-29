/**
 * A tag's landing page: `/tags/:tag` lists the published blogs carrying it.
 *
 * It adds nothing to the archive's vocabulary. The hero is the Dawn header every
 * public page uses, and the results are `BlogResultsList`, the same featured
 * story, cards and pager `/blog` draws, so the topic pages of E1 can reuse them.
 */

import {
  ActionLink,
  ContentContainer,
  EmptyState,
  Eyebrow,
  Heading,
  Section,
  SignalLine,
  SignalRoute,
  SignalTarget,
  Stack,
  Text,
  pluralise,
} from '../../../design-system'
import BlogResultsList from '../../blog/components/BlogResultsList'
import { useTagArchive } from '../useTagArchive'

const PAGE_SIZE = 10
const RESULTS_EYEBROW = 'Latest blogs'

const TagPage = () => {
  const { tag, posts, total, page, loading, error, languageDivider, setPage, retry } =
    useTagArchive(PAGE_SIZE)
  const title = tag === undefined ? 'Unknown tag' : `#${tag}`
  const hasCount = !loading && !error && total > 0

  return (
    <ContentContainer>
      <Section>
        <Stack gap={12}>
          <SignalRoute as="header" pace="order" trigger="mount">
            <Stack gap={4} maxW="4xl">
              <SignalTarget>
                <Eyebrow as="p">Tag</Eyebrow>
              </SignalTarget>

              <Heading as="h1" recipe="display">
                {title}
              </Heading>

              {hasCount ? (
                <Text as="p" recipe="prose" aria-live="polite">
                  {pluralise(total, 'blog')}
                </Text>
              ) : null}
            </Stack>

            <SignalLine mt={8} />
          </SignalRoute>

          <BlogResultsList
            posts={posts}
            total={total}
            page={page}
            pageSize={PAGE_SIZE}
            loading={loading}
            error={error}
            onRetry={retry}
            onPageChange={setPage}
            heading={`Blogs tagged ${title}`}
            eyebrow={RESULTS_EYEBROW}
            languageDivider={languageDivider}
            subject="the blogs for this tag"
            emptyState={
              <EmptyState
                subject="blogs"
                nextAction="Check back later, or keep browsing the latest writing across Horizon."
                align="start"
              >
                <ActionLink
                  to="/blog"
                  underline="hover"
                  color="action.primary"
                  fontWeight="semibold"
                >
                  Browse all blogs
                </ActionLink>
              </EmptyState>
            }
          />
        </Stack>
      </Section>
    </ContentContainer>
  )
}

export default TagPage

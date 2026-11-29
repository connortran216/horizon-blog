/**
 * Home's "Most read" block.
 *
 * It loads itself and renders nothing until the backend has a real most-read
 * list, so an absent block leaves no heading, no gap and no placeholder, and
 * Home's other sections never wait for it. The rank is position only ("No. 1"):
 * the order is the backend's and no view count is ever shown.
 *
 * A blog may also be the Signature or a recent blog on the same page, so these
 * cards carry no cover `view-transition-name`.
 */

import {
  Eyebrow,
  Grid,
  Heading,
  Reveal,
  Stack,
  Stagger,
  hierarchyContext,
} from '../../../design-system'
import { useMostReadPosts } from '../useMostReadPosts'
import StoryCard from './StoryCard'

const MOST_READ_EYEBROW = 'Most read'
const MOST_READ_HEADING = 'What readers are reading this week'
const MOST_READ_LABELS = hierarchyContext(MOST_READ_EYEBROW, MOST_READ_HEADING)

const MostReadSection = () => {
  const posts = useMostReadPosts()

  if (posts.length === 0) return null

  return (
    <Stack as="section" gap={6} aria-labelledby="home-most-read-heading">
      <Reveal duration="reveal">
        <Stack gap={2} minW={0}>
          <Eyebrow as="p">{MOST_READ_EYEBROW}</Eyebrow>
          <Heading id="home-most-read-heading" as="h2" recipe="sectionTitle">
            {MOST_READ_HEADING}
          </Heading>
        </Stack>
      </Reveal>

      <Grid columns={3} gap={8}>
        <Stagger>
          {posts.map((post, index) => (
            <StoryCard
              key={post.id}
              post={post}
              sectionLabels={MOST_READ_LABELS}
              label={`No. ${index + 1}`}
              coverTransition={false}
            />
          ))}
        </Stagger>
      </Grid>
    </Stack>
  )
}

export default MostReadSection

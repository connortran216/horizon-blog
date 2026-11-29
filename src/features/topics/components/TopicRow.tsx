/**
 * A row of the topics that have blogs, each a link to its topic page.
 *
 * Shared by Home (with a heading) and /blog (without one: the "Topics" eyebrow
 * labels the row). It draws nothing for an empty list, so while the topics load,
 * when the request fails, and when no topic has a blog the page has no heading, no
 * gap and no placeholder. The chips are real anchors: modified click and Enter are
 * the browser's own, and the count is part of each link's accessible name rather
 * than a second stop. The row is not a `nav`, so the site navigation stays the only
 * landmark of its kind.
 */

import { Box } from '@chakra-ui/react'

import { Chip, Eyebrow, Heading, Reveal, Stack, Stagger, pluralise } from '../../../design-system'
import { space } from '../../../theme/tokens'
import type { TopicLink } from '../topics.presentation'

const ROW_LABEL = 'Browse by topic'
const HEADING_ID = 'topic-row-heading'

interface TopicRowProps {
  topics: readonly TopicLink[]
  /** A visible h2, for a page whose row is a section of its own (Home). */
  heading?: string
}

// A chip can truncate a long name, so the full name and count ride on the link's
// accessible name and on its title (for a pointer).
const label = (topic: TopicLink) => `${topic.name}, ${pluralise(topic.count, 'blog')}`

const TopicRow = ({ topics, heading }: TopicRowProps) => {
  if (topics.length === 0) return null

  return (
    <Stack
      as={heading ? 'section' : 'div'}
      gap={4}
      aria-labelledby={heading ? HEADING_ID : undefined}
    >
      <Reveal duration="reveal">
        <Stack gap={2} minW={0}>
          <Eyebrow as="p">Topics</Eyebrow>
          {heading ? (
            <Heading id={HEADING_ID} as="h2" recipe="sectionTitle">
              {heading}
            </Heading>
          ) : null}
        </Stack>
      </Reveal>

      {/*
        A div list rather than a `ul`: `Stagger` wraps each item in a `div`, which a
        `ul` cannot hold. The roles carry the list semantics.
      */}
      <Box
        role="list"
        aria-label={heading ? undefined : ROW_LABEL}
        aria-labelledby={heading ? HEADING_ID : undefined}
        display="flex"
        flexWrap="wrap"
        gap={space[2]}
        minW={0}
        // The flex items are Stagger's Reveal wrappers, whose `min-width: auto` would
        // keep a long name from shrinking; the chip inside truncates it.
        sx={{ '& > *': { minW: 0, maxW: '100%' } }}
      >
        <Stagger>
          {topics.map((topic) => (
            <Box key={topic.slug} role="listitem" minW={0} maxW="100%">
              <Chip href={topic.href} aria-label={label(topic)} title={label(topic)}>
                {topic.name}
                <Box as="span" color="text.muted" marginInlineStart={space[2]}>
                  {topic.count}
                </Box>
              </Chip>
            </Box>
          ))}
        </Stagger>
      </Box>
    </Stack>
  )
}

export default TopicRow

/**
 * The line above a post's title: the editorial label ("Most read") and, when the
 * post has one, its topic as a link to the topic page.
 *
 * The topic is a kicker, not another chip: topics and tags are different
 * concepts and must not look alike. It is set in the eyebrow typography, and it is
 * raised above a card's full-card link overlay the way the tag chips are, so it
 * stays reachable by Tab and opens in a new tab on modified click. A post with no
 * topic (or no label) draws nothing for it; with neither, the row is not drawn.
 */

import { Box } from '@chakra-ui/react'

import { space } from '../../../theme/tokens'
import { ActionLink } from '../../components/actions'
import { Eyebrow } from '../../components/typography'
import type { PostSummary } from './content.logic'

export interface PostKickerRowProps {
  /** The resolved label, or null when it was dropped. */
  label?: string | null
  topic?: PostSummary['topic']
}

export function PostKickerRow({ label, topic }: PostKickerRowProps) {
  if (!label && !topic) return null

  return (
    <Box
      display="flex"
      flexWrap="wrap"
      alignItems="baseline"
      columnGap={space[3]}
      rowGap={space[1]}
    >
      {label ? <Eyebrow as="p">{label}</Eyebrow> : null}
      {topic ? (
        <Box position="relative" zIndex={1} minW={0}>
          <ActionLink
            to={topic.href}
            underline="hover"
            color="action.primary"
            aria-label={`Topic: ${topic.name}`}
            textStyle="meta"
            textTransform="uppercase"
            letterSpacing="wider"
            fontWeight="semibold"
          >
            {topic.name}
          </ActionLink>
        </Box>
      ) : null}
    </Box>
  )
}

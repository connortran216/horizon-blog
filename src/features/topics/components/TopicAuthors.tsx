/**
 * Who writes most in a topic: up to five authors, each linking to their page.
 * Renders nothing for a topic with no authors yet.
 */

import { Box } from '@chakra-ui/react'

import { toPublicAuthorPath, type PublicTopicAuthor } from '../../../core'
import { AuthorIdentity, Heading, Reveal, Stack, Text, pluralise } from '../../../design-system'
import { space } from '../../../theme/tokens'

interface TopicAuthorsProps {
  authors: readonly PublicTopicAuthor[]
  topicName: string
}

/** An author's page, or undefined when none can be built (the author then shows unlinked). */
const authorHref = (author: PublicTopicAuthor): string | undefined => {
  try {
    return toPublicAuthorPath(author.id, author.name)
  } catch {
    return undefined
  }
}

const TopicAuthors = ({ authors, topicName }: TopicAuthorsProps) => {
  if (authors.length === 0) return null

  return (
    <Reveal duration="reveal">
      <Stack as="section" gap={4} aria-labelledby="topic-authors-heading">
        <Heading id="topic-authors-heading" as="h2" recipe="sectionTitle">
          Who writes here
        </Heading>

        <Box
          as="ul"
          listStyleType="none"
          m={0}
          p={0}
          display="flex"
          flexWrap="wrap"
          columnGap={space[8]}
          rowGap={space[4]}
        >
          {authors.map((author) => (
            <Box as="li" key={author.id} minW={0}>
              <Stack gap={1}>
                <AuthorIdentity
                  size="md"
                  author={{
                    name: author.name,
                    avatarUrl: author.avatarUrl ?? null,
                    profileHref: authorHref(author),
                  }}
                />
                <Text as="p" recipe="metadata">
                  {`${pluralise(author.postCount, 'blog')} in ${topicName}`}
                </Text>
              </Stack>
            </Box>
          ))}
        </Box>
      </Stack>
    </Reveal>
  )
}

export default TopicAuthors

/**
 * Who wrote this, at the end of a post.
 *
 * Portrait, name (the author page), bio, follower count, the shared Follow button, up to two of
 * the author's other posts and one line inviting the reader to write. It sits in the reader's
 * `authorBlock` region, after the feedback and before the conversation, and never blocks or
 * replaces the article: when the public profile fails it keeps the owner's name and portrait from
 * the post, and when the posts fail the list is simply absent.
 */

import { useId } from 'react'
import { Box, Flex } from '@chakra-ui/react'

import { useAuth } from '../../../context/AuthContext'
import { can } from '../../../core/authorization/authorization'
import {
  ActionLink,
  Avatar,
  Divider,
  Eyebrow,
  Heading,
  PostRow,
  Reveal,
  Skeleton,
  Stack,
  Text,
  hierarchyContext,
  useMotionPolicy,
} from '../../../design-system'
import { space } from '../../../theme/tokens'
import { writeEntryPath } from '../../../app/layouts/navbar.logic'
import { FollowButton } from '../../follow/components/FollowButton'
import { followerLabel } from '../../follow/follow.logic'
import { useFollowState } from '../../follow/followStore'
import { useResolvedCoverMedia } from '../../media/useResolvedCoverImage'
import { toPostSummary } from '../postSummary.presentation'
import type { PostAuthorBlockData } from '../usePostAuthorBlock'
import type { BlogArchiveSummary } from '../blog.types'

/** `PostRow`'s own thumbnail track: 88px below `sm`, 144px above it. */
const COVER_SIZES = '(min-width: 480px) 144px, 88px'

export interface PostAuthorBlockProps {
  authorId: number
  /** The owner's name and portrait from the post, shown whatever the profile request does. */
  ownerName: string
  ownerAvatarUrl?: string
  /** The author page, from `getAuthorArchivePath`. */
  authorPath?: string | null
  data: PostAuthorBlockData
}

const AuthorPostRow = ({
  post,
  sectionLabels,
}: {
  post: BlogArchiveSummary
  sectionLabels: readonly string[]
}) => {
  const coverMedia = useResolvedCoverMedia(post.featuredImage)
  const summary = toPostSummary(post, coverMedia, { coverSizes: COVER_SIZES, withAuthor: false })

  return <PostRow post={summary} sectionLabels={sectionLabels} titleAs="h3" compact />
}

const PostAuthorBlock = ({
  authorId,
  ownerName,
  ownerAvatarUrl,
  authorPath = null,
  data,
}: PostAuthorBlockProps) => {
  const headingId = useId()
  const policy = useMotionPolicy()
  const { user } = useAuth()
  const { profile, profileStatus, otherPosts, postsStatus } = data
  const { followerCount } = useFollowState(authorId, { initialCount: profile?.follower_count })

  const name = profile?.name || ownerName
  const avatarUrl = profile?.avatar_url || ownerAvatarUrl
  const bio = profile?.bio?.trim()
  const writeTo = writeEntryPath({
    signedIn: Boolean(user),
    canWrite: can(user?.authorization, 'content:manage:own'),
  })
  const listHeading = `More from ${name}`
  const sectionLabels = hierarchyContext(listHeading)
  const profileLoading = profileStatus === 'loading'
  // Without the profile the block is the owner's name and portrait only: no bio, count or posts.
  const profileFailed = profileStatus === 'failed'

  const block = (
    <Stack as="section" gap={6} aria-labelledby={headingId}>
      <Divider />

      <Stack gap={3}>
        <Eyebrow as="p">Written by</Eyebrow>

        <Flex align="center" gap={space[3]} minW={0}>
          <Box aria-hidden="true" flexShrink={0}>
            <Avatar name={name} src={avatarUrl} size="md" />
          </Box>
          <Heading id={headingId} as="h2" recipe="cardTitle" minW={0} overflowWrap="anywhere">
            {authorPath ? (
              <ActionLink to={authorPath} underline="hover" color="text.primary">
                {name}
              </ActionLink>
            ) : (
              name
            )}
          </Heading>
        </Flex>

        {profileLoading ? (
          <Skeleton
            shape={{ shape: 'text', textStyle: 'body', lines: 2 }}
            label="the author's profile"
          />
        ) : (
          <>
            {bio ? <Text recipe="body">{bio}</Text> : null}
            {followerCount === undefined || profileFailed ? null : (
              <Text recipe="metadata">{followerLabel(followerCount)}</Text>
            )}
          </>
        )}

        {/* Its own width, not the column's: a full-width "Follow" reads as the page's main action. */}
        <Box alignSelf="flex-start">
          <FollowButton
            authorId={authorId}
            authorName={name}
            size="md"
            initialCount={profile?.follower_count}
          />
        </Box>
      </Stack>

      {postsStatus === 'loading' && !profileFailed ? (
        <Stack gap={3}>
          <Skeleton shape={{ shape: 'block', height: 16 }} label="more from this author" />
          <Skeleton shape={{ shape: 'block', height: 16 }} />
        </Stack>
      ) : otherPosts.length > 0 && !profileFailed ? (
        <Stack gap={2}>
          <Heading as="h3" recipe="cardTitle">
            {listHeading}
          </Heading>
          <Stack as="ul" gap={2} listStyleType="none" margin={0} padding={0}>
            {otherPosts.map((post) => (
              <li key={post.id}>
                <AuthorPostRow post={post} sectionLabels={sectionLabels} />
              </li>
            ))}
          </Stack>
        </Stack>
      ) : null}

      <Text recipe="body">
        Have something to say?{' '}
        <ActionLink to={writeTo} underline="always">
          Write on Horizon
        </ActionLink>
        .
      </Text>
    </Stack>
  )

  return policy.reduced ? block : <Reveal>{block}</Reveal>
}

export default PostAuthorBlock

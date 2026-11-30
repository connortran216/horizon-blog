/**
 * Who an author is, beside their archive.
 *
 * The design system's `ProfileHeader`: portrait, name, biography and the counts
 * that describe the writing underneath. The public archive and the owner's own
 * profile are the same identity block wearing a different eyebrow, so they are
 * one pattern rather than two hand-drawn cards that drift apart.
 *
 * "Followers" is real: the backend's `follower_count` on the public profile, replaced by the
 * follow store's number once a reader follows or unfollows, and left out when the backend sends
 * none. The earlier invented counts ("18.2k", "760") stay gone, and there is no following count:
 * `DESIGN.md` forbids invented content.
 */

import { FiArrowRight } from 'react-icons/fi'

import { ActionLink, ProfileHeader, type ProfileStat } from '../../../design-system'
import { FollowButton } from '../../follow/components/FollowButton'
import { useFollowState } from '../../follow/followStore'
import { authorArchiveFacts, toAuthorIdentity } from '../authorArchive.presentation'
import { AuthorArchiveUser } from '../authors.types'

interface AuthorArchiveHeroProps {
  author: AuthorArchiveUser
  /** `null` while the post list is loading or has failed; the count is then omitted. */
  totalPosts: number | null
}

const AuthorArchiveHero = ({ author, totalPosts }: AuthorArchiveHeroProps) => {
  /*
   * The count is omitted entirely until it is known rather than shown as "...".
   * An ellipsis where a number belongs reads as a number the page is hiding.
   */
  const published = authorArchiveFacts(totalPosts).find((fact) => fact.kind === 'posts')
  const { followerCount } = useFollowState(author.id, { initialCount: author.follower_count })
  const items: ProfileStat[] = [
    ...(published ? [{ label: 'Published', value: published.label }] : []),
    ...(followerCount === undefined
      ? []
      : [{ label: 'Followers', value: followerCount.toLocaleString('en-US') }]),
  ]
  const stats = items.length > 0 ? items : undefined

  return (
    <ProfileHeader
      profile={{
        name: author.name,
        avatarUrl: toAuthorIdentity(author).avatarUrl,
        bio: author.bio?.trim() || undefined,
      }}
      eyebrow="Author"
      stats={stats}
      actions={
        <>
          <FollowButton
            authorId={author.id}
            authorName={author.name}
            initialCount={author.follower_count}
          />
          <ActionLink
            to="/blog"
            underline="hover"
            iconEnd={<FiArrowRight aria-hidden="true" />}
            color="action.primary"
            fontWeight="semibold"
          >
            Browse all blogs
          </ActionLink>
        </>
      }
    />
  )
}

export default AuthorArchiveHero

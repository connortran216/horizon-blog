/**
 * One of Home's latest blogs.
 *
 * The card itself is the design system's `PostCard`; this component exists only
 * to resolve the cover, which is a hook and therefore cannot live in the pure
 * adapter, and to hand the pattern the section's own words so it can drop a
 * label that would merely echo the heading above it.
 *
 * The "Lead blog" / "Recent blog" badges are gone. They sat under a section
 * headed "Recent blogs" and repeated it on every card, which is the exact
 * failure `hierarchy.logic.ts` was written for.
 */

import { PostCard, postCoverTransitionName } from '../../../design-system'
import type { BlogPostSummary } from '../../../core'
import { toPostSummary } from '../../blog/postSummary.presentation'
import { useResolvedCoverMedia } from '../../media/useResolvedCoverImage'

const COVER_SIZES = '(min-width: 1169px) 33vw, (min-width: 801px) 50vw, 100vw'

interface StoryCardProps {
  post: BlogPostSummary
  /** The enclosing section's eyebrow and heading, for label de-duplication. */
  sectionLabels?: readonly string[]
  /** A short editorial label for the card's eyebrow, such as a rank ("No. 1"). */
  label?: string
  /**
   * Whether the cover carries a `view-transition-name`. A section that may
   * repeat a blog shown elsewhere on the page turns it off so two elements
   * never share a name.
   */
  coverTransition?: boolean
}

const StoryCard = ({ post, sectionLabels = [], label, coverTransition = true }: StoryCardProps) => {
  const coverMedia = useResolvedCoverMedia(post.featuredImage)
  const summary = toPostSummary(post, coverMedia, { coverSizes: COVER_SIZES })

  return (
    <PostCard
      post={summary}
      topicPresentation="compact"
      label={label}
      sectionLabels={sectionLabels}
      coverSizes={COVER_SIZES}
      /*
       * Spec 008 ("Preserve Landing Card Cover") requires the whole cover to
       * stay visible on this card: quiet surrounding space is preferred over
       * cutting the artwork.
       */
      coverFit="contain"
      coverTransitionName={
        coverTransition ? (postCoverTransitionName(summary.id) ?? undefined) : undefined
      }
    />
  )
}

export default StoryCard

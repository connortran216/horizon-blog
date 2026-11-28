/**
 * One blog in an author's archive.
 *
 * The design system's `PostRow`: the dense listing form, separated from its
 * siblings by a rule rather than boxed. It shows no thumbnail because the
 * author archive does not show covers - a row of placeholder plates would be
 * furniture standing in for data the list does not use.
 */

import { PostRow } from '../../../design-system'
import { toAuthorPostSummary } from '../authorArchive.presentation'
import type { BlogPostSummary } from '../../../core'

interface AuthorArchiveStoryListItemProps {
  post: BlogPostSummary
}

const AuthorArchiveStoryListItem = ({ post }: AuthorArchiveStoryListItemProps) => (
  <PostRow post={toAuthorPostSummary(post)} showCover={false} titleAs="h3" />
)

export default AuthorArchiveStoryListItem

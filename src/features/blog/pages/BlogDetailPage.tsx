/**
 * The public reading page.
 *
 * Composition only. `useBlogPostDetail`, `useSeriesContext`,
 * `useReaderSession`, `useReaderInteractions`, `useResolvedMarkdownMedia` and
 * the related-posts request are untouched - what changed is which frame draws
 * the result.
 *
 * Two facts the hook already carried are now distinguished on screen. A blog
 * that is not published is missing; a request that failed is an error. They
 * used to render the same grey sentence, so a reader could not tell "this does
 * not exist" from "try again in a moment".
 */

import { useEffect, useMemo, useState } from 'react'
import { Box } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import BlogReaderFrame from '../components/BlogReaderFrame'
import { useBlogPostDetail } from '../useBlogPostDetail'
import {
  getPostAuthorArchivePath,
  getPostAuthorAvatar,
  getPostAuthorId,
  getPostAuthorName,
} from '../blog.utils'
import { useResolvedMarkdownMedia } from '../../media/useResolvedMarkdown'
import ReaderInteractionBar from '../../reader-interactions/components/ReaderInteractionBar'
import { useReaderInteractions } from '../../reader-interactions/useReaderInteractions'
import { useReaderSession } from '../../reader-interactions/useReaderSession'
import RelatedPosts from '../components/RelatedPosts'
import { BlogPostSummary } from '../../../core/types/blog.types'
import { ErrorBoundary, extractMarkdownHeadings, getBlogService } from '../../../core'
import { extractArticleCoverImage } from '../articleCoverImage.logic'
import { articleCoverFrom } from '../articleCover.presentation'
import { useAuth } from '../../../context/AuthContext'
import { useLanguagePriority } from '../../../context/LanguagePriorityContext'
import { languagePriorityArg } from '../../../core/utils/language-priority'
import CommentSection from '../../comments/components/CommentSection'
import PostAuthorBlock from '../components/PostAuthorBlock'
import { usePostAuthorBlock } from '../usePostAuthorBlock'
import { authorBlockVisible } from '../postAuthorBlock.logic'
import { FollowButton } from '../../follow/components/FollowButton'
import SeriesContextCard from '../../series/components/SeriesContextCard'
import { useSeriesContext } from '../../series/useSeriesContext'
import { postCoverTransitionName } from '../../../design-system'

/** Fewer than three headings is a list, not a map. */
const MIN_TABLE_OF_CONTENTS_HEADINGS = 3

const BlogDetailPage = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { post, loading, emptyStateMessage, statusCode } = useBlogPostDetail()
  const [relatedPosts, setRelatedPosts] = useState<BlogPostSummary[]>([])
  const { priority } = useLanguagePriority()
  const seriesContext = useSeriesContext(post?.id)

  const resolvedMedia = useResolvedMarkdownMedia(post?.content_markdown || '')
  const allHeadings = useMemo(
    () => extractMarkdownHeadings(post?.content_markdown || ''),
    [post?.content_markdown],
  )
  const headings = useMemo(
    () => (allHeadings.length >= MIN_TABLE_OF_CONTENTS_HEADINGS ? allHeadings : []),
    [allHeadings],
  )
  /*
   * `/posts/:id` carries no dedicated cover field - only `content_markdown` -
   * so the article's cover is a promotion of its own opening image, when the
   * body opens with one standing alone (see `articleCoverImage.logic.ts` for
   * exactly what qualifies). Read from the same already-resolved markdown
   * `Prose` renders, so a `media://` token is already a real URL by the time
   * this runs.
   *
   * The promoted block is removed from `articleContent` below - otherwise the
   * same picture would render twice, once lifted into the cover slot and
   * once more at the top of the article `Prose` draws from `resolvedContent`.
   * A post that does not open with a standalone image is untouched: no cover,
   * and the body renders exactly as it always has.
   */
  const articleCover = useMemo(
    () => extractArticleCoverImage(resolvedMedia.content),
    [resolvedMedia.content],
  )
  const articleContent = articleCover ? articleCover.content : resolvedMedia.content
  /*
   * Shaped with its resized variants, not just the URL the markdown carries -
   * that URL is the original upload, and rendering it bare fetched a 1 MB PNG
   * into an 873px frame. See `articleCoverFrom`.
   */
  const coverImage =
    post && articleCover
      ? articleCoverFrom(articleCover.cover, post.title, resolvedMedia.sources)
      : null
  /**
   * The caption the author wrote directly under the cover, when there is one
   * - see `extractArticleCoverImage` for exactly what qualifies. Rendered
   * beside the image in the `cover` slot rather than left in `articleContent`
   * as the article's first paragraph, so the two stay visually together
   * instead of separating across the identity and metadata between them.
   */
  const coverCaption = articleCover?.caption ?? null
  const coverTransitionName = post ? postCoverTransitionName(String(post.id)) : null
  const authorArchivePath = post ? getPostAuthorArchivePath(post) : null
  const shareUrl = typeof window === 'undefined' ? undefined : window.location.href
  const readerSession = useReaderSession({
    postId: post?.id,
    enabled: Boolean(post),
  })
  const readerInteractions = useReaderInteractions({
    postId: post?.id,
    title: post?.title,
    shareUrl,
    sessionId: readerSession.sessionId,
    enabled: Boolean(post),
  })

  useEffect(() => {
    if (!post?.id) {
      setRelatedPosts([])
      return
    }

    let isCurrent = true
    getBlogService()
      .getRelatedPosts(String(post.id), 3, ...languagePriorityArg(priority))
      .then((posts) => {
        if (isCurrent) {
          setRelatedPosts(posts)
        }
      })
      .catch(() => {
        if (isCurrent) {
          setRelatedPosts([])
        }
      })

    return () => {
      isCurrent = false
    }
  }, [post?.id, priority])

  const authorId = post ? getPostAuthorId(post) : undefined
  const authorBlock = usePostAuthorBlock({
    authorId,
    currentPostId: post?.id,
    enabled: Boolean(post),
  })

  /*
   * A 404 is a blog that is not published; anything else that stopped the
   * request from arriving is a failure the reader may be able to retry. The
   * hook has always told these apart - the page never showed the difference.
   */
  const isMissing = !loading && !post && (statusCode === 404 || statusCode === undefined)
  const loadError = !loading && !post && !isMissing ? emptyStateMessage : null

  return (
    <BlogReaderFrame
      post={post}
      loading={loading}
      isMissing={isMissing}
      loadError={loadError}
      resolvedContent={articleContent}
      resolvedMedia={resolvedMedia.sources}
      coverImage={coverImage}
      coverCaption={coverCaption}
      coverTransitionName={coverTransitionName}
      onBack={() => navigate('/blog')}
      backLabel="Back to Blog"
      authorArchivePath={authorArchivePath}
      authorAction={
        post ? (
          <FollowButton
            authorId={getPostAuthorId(post)}
            authorName={getPostAuthorName(post)}
            size="sm"
            variant="inline"
          />
        ) : undefined
      }
      showReadingProgress={true}
      headings={headings}
      onReadingProgressChange={readerSession.handleReadingProgressChange}
      onContentClick={readerSession.handleContentClick}
      interactionSection={
        <ReaderInteractionBar
          state={readerInteractions.state}
          isHeartLoading={readerInteractions.isHeartLoading}
          isShareLoading={readerInteractions.isShareLoading}
          isAuthenticated={Boolean(user)}
          onToggleHeart={readerInteractions.toggleHeart}
          onShare={readerInteractions.share}
        />
      }
      authorSection={
        post && authorId !== undefined && authorBlockVisible({ authorId }) ? (
          /* Silent on failure, like the discussion: the article never shows an error about it. */
          <ErrorBoundary fallback={<Box aria-hidden="true" />}>
            <PostAuthorBlock
              authorId={authorId}
              ownerName={getPostAuthorName(post)}
              ownerAvatarUrl={getPostAuthorAvatar(post)}
              authorPath={authorArchivePath}
              data={authorBlock}
            />
          </ErrorBoundary>
        ) : undefined
      }
      discussionSection={
        post?.id ? (
          /*
           * The discussion is the one section built from reader-written data,
           * and it is the only one whose failure has no business reaching the
           * article. `useBlogComments` already contains every transport
           * failure, but a throw while rendering a comment is not a transport
           * failure - unhandled, it unmounts this whole page and takes the
           * article with it. The boundary keeps that blast radius to the
           * section, the same way the article body's own boundary does. The
           * fallback is silent on purpose: a reader who never asked about
           * comments should not be handed an error about them.
           */
          <ErrorBoundary fallback={<Box aria-hidden="true" />}>
            <CommentSection postId={post.id} />
          </ErrorBoundary>
        ) : undefined
      }
      seriesSection={seriesContext ? <SeriesContextCard context={seriesContext} /> : undefined}
      relatedSection={relatedPosts.length > 0 ? <RelatedPosts posts={relatedPosts} /> : undefined}
    />
  )
}

export default BlogDetailPage

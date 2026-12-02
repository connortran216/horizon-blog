/**
 * Horizon Design System v2 - the reading page's frame.
 *
 * A TOC rail beside a reading column on a wide screen; one column, with the TOC
 * as a disclosure above the article, on a narrow one. The reading column is a
 * `ProseMeasure`, so the measure is the same 68ch whatever is around it.
 *
 * The wide grid is `200px rail / article / 200px` - a mirrored, empty column
 * the same width as the rail, so the article's own margins come out equal by
 * construction rather than by whatever the rail happened to leave over. That
 * mirroring has to come from somewhere: the frame renders at `width="reading"`
 * rather than the shared `content` frame, which is what gives the article
 * enough room either side of it to still reach the 68ch prose measure - see
 * `layout.readingFrame`.
 *
 * The slots are named after the regions in `reader.logic.ts`, and they are in
 * that order in the markup. That is what makes `dsv2.5.3` acceptance 3
 * structural rather than a matter of discipline: there is no slot between
 * `metadata` and `prose` that a reaction bar could be passed into, so feedback
 * cannot migrate up into the opening metadata without changing this file and
 * failing `reader.test.ts`.
 */

import { forwardRef, type ForwardedRef, type ReactNode, type RefObject } from 'react'
import { Box } from '@chakra-ui/react'

import { layout, space } from '../../../theme/tokens'
import {
  ContentContainer,
  layoutBreakpoints,
  type ContentContainerProps,
} from '../../components/layout'
import { ErrorState, MissingState, PageLoading, RetryAction } from '../../components/feedback'
import { Heading } from '../../components/typography'
import { TOC } from './TOC'
import type { ReaderHeading } from './reader.logic'

export interface ReaderFrameProps extends Omit<ContentContainerProps, 'as' | 'children' | 'title'> {
  /** Interface identity: the back link and the topic line. Never in the post's language. */
  identity?: ReactNode
  /** The post's own title, in the post's language. */
  title?: ReactNode
  /** The opening metadata: author, date, reading time, topics. No feedback. */
  metadata?: ReactNode
  cover?: ReactNode
  /**
   * The language the post is written in (`en`, `vi`). It is declared only on the
   * elements holding the post's own title, metadata, cover and prose: the
   * interface around them (back link, contents, series, reactions, comments,
   * related posts) stays in the document language.
   * Leave it out when the language is not known.
   */
  lang?: string
  /** The prose. Usually a `Prose`. */
  children?: ReactNode
  /** Reading context for the Series this blog belongs to. */
  seriesContext?: ReactNode
  /** Reactions and sharing. After the prose, never before it. */
  feedback?: ReactNode
  /** Who wrote this, at the end: after the feedback, before the conversation. */
  authorBlock?: ReactNode
  discussion?: ReactNode
  related?: ReactNode

  headings?: readonly ReaderHeading[]
  activeHeadingId?: string | null
  onNavigateHeading?: (id: string) => void

  /** Attached to the reading column, for `ReadingProgress` to measure. */
  contentRef?: RefObject<HTMLDivElement>

  isLoading?: boolean
  /** The blog could not be loaded. */
  error?: string | null
  onRetry?: () => void
  /** The blog does not exist, or is not published. */
  isMissing?: boolean
  /**
   * Ways onward from an error or a missing blog - usually a couple of
   * `ActionLink`s. The frame asks for them rather than building them because
   * where "onward" goes is the application's routing, not the reader's layout.
   */
  recovery?: ReactNode
}

/**
 * A state that replaces the whole article still has to be a page.
 *
 * The missing and error states used to render a bare `FeedbackSurface` into the
 * document: one grey sentence, no `h1`, and - for a missing blog - nothing to
 * click. The Series page had already worked this out and gives a missing Series
 * a headline, a retry and two links; this is the same substance, arranged by
 * the frame so both reading routes get it rather than one page remembering to.
 */
function ReaderStatePage({
  containerRef,
  title,
  children,
  ...rest
}: {
  containerRef: ForwardedRef<HTMLDivElement>
  title: string
  children: ReactNode
} & Omit<ContentContainerProps, 'as' | 'children' | 'title'>) {
  return (
    <ContentContainer ref={containerRef} as="div" width="prose" {...rest}>
      <Box display="flex" flexDirection="column" gap={space[6]}>
        <Heading as="h1" recipe="pageTitle">
          {title}
        </Heading>
        {children}
      </Box>
    </ContentContainer>
  )
}

export const ReaderFrame = forwardRef<HTMLDivElement, ReaderFrameProps>(function ReaderFrame(
  {
    identity,
    title,
    metadata,
    cover,
    lang,
    children,
    seriesContext,
    feedback,
    authorBlock,
    discussion,
    related,
    headings = [],
    activeHeadingId = null,
    onNavigateHeading,
    contentRef,
    isLoading = false,
    error = null,
    onRetry,
    isMissing = false,
    recovery,
    ...rest
  },
  ref,
) {
  if (isLoading) {
    return <PageLoading task="this blog" />
  }

  if (error) {
    return (
      <ReaderStatePage containerRef={ref} title="This blog did not load" {...rest}>
        {/* No `detail`: `error` is whatever the transport said, and "HTTP 503"
            is not a sentence a reader can act on. */}
        <ErrorState failedAction="load this blog" align="start">
          <Box display="flex" flexWrap="wrap" alignItems="center" gap={space[3]}>
            {onRetry ? <RetryAction failedAction="load this blog" onRetry={onRetry} /> : null}
            {recovery}
          </Box>
        </ErrorState>
      </ReaderStatePage>
    )
  }

  if (isMissing) {
    return (
      <ReaderStatePage containerRef={ref} title="This blog is not here" {...rest}>
        {/*
          No retry. A blog that is not published or no longer exists answers the
          same way to a second request, and a button that cannot work is worse
          than no button - which is why this state carries links instead.
        */}
        <MissingState
          subject="this blog"
          detail="It may have been unpublished, or the link may be out of date."
          align="start"
        >
          <Box display="flex" flexWrap="wrap" alignItems="center" gap={space[3]}>
            {recovery}
          </Box>
        </MissingState>
      </ReaderStatePage>
    )
  }

  return (
    <ContentContainer ref={ref} as="div" width="reading" {...rest}>
      <Box
        display="grid"
        /*
         * Symmetric on purpose: a mirrored, empty `200px` column on the
         * article's far side (`w11.1`). The rail's own column and its gap are
         * the reason the article used to sit off-centre - `minmax(0, 1fr)`
         * gave every leftover pixel to the article alone, so the rail's
         * 200px + the gap next to it read as a lopsided left margin with
         * nothing to balance it on the right. Mirroring that same width as a
         * third, unoccupied track costs the article that much space back,
         * but it is what makes the article's own left and right margins equal
         * by construction, at every width and whether or not the rail still
         * has more to scroll - see `containerMaxWidth('reading')` for where
         * the room for this comes from.
         *
         * Only switches on at `layoutBreakpoints.readerRail` (1400px, `w11.4`),
         * not `lg` (1001px): below 1400px the rail's 528px of overhead (its
         * own column, its gap, and both mirrored) left the article narrower
         * than the disclosure-only single column already gives it for free -
         * see `breakpoints.xxl` for the arithmetic.
         */
        gridTemplateColumns={{
          base: '1fr',
          [layoutBreakpoints.readerRail]: '200px minmax(0, 1fr) 200px',
        }}
        gap={{ base: space[6], [layoutBreakpoints.readerRail]: space[16] }}
        alignItems="start"
      >
        {/* The rail is hidden rather than unmounted below `readerRail` so the
            disclosure and the rail never both exist and duplicate the nav
            landmark. */}
        <Box display={{ base: 'none', [layoutBreakpoints.readerRail]: 'block' }}>
          <TOC
            headings={headings}
            activeId={activeHeadingId}
            variant="rail"
            onNavigate={onNavigateHeading}
          />
        </Box>

        <Box as="article" minW={0} display="flex" flexDirection="column" gap={space[6]}>
          {/*
           * Below the rail, this wrapper is the one place that decides how
           * wide the title, the metadata, the disclosure and the cover are -
           * `layout.articleMeasure` (`w11.5`), the pixel width of the 68ch
           * prose measure at the desktop prose size, centred with `mx=auto`.
           * Without it, this content filled the whole (`w11.2`-widened)
           * `reading` frame while `Prose` still stopped itself at 68ch inside
           * it: the title and the cover spanning the full column, the actual
           * text sitting flush left in a fraction of it - the same
           * off-centre reading `w11.1` fixed one column further out.
           *
           * At and above the rail, this is switched off (`maxW: 'none'`,
           * `mx: '0'`): the grid track above already sizes and centres the
           * article by itself (`w11.1`), and capping this wrapper there too
           * would just shrink it a second time.
           */}
          <Box
            width="100%"
            maxW={{ base: layout.articleMeasure, [layoutBreakpoints.readerRail]: 'none' }}
            mx={{ base: 'auto', [layoutBreakpoints.readerRail]: '0' }}
            display="flex"
            flexDirection="column"
            gap={space[6]}
          >
            {identity ? <Box as="header">{identity}</Box> : null}
            {title || metadata ? (
              <Box lang={lang} display="flex" flexDirection="column" gap={space[6]}>
                {title}
                {metadata}
              </Box>
            ) : null}

            <Box display={{ base: 'block', [layoutBreakpoints.readerRail]: 'none' }}>
              <TOC
                headings={headings}
                activeId={activeHeadingId}
                variant="disclosure"
                onNavigate={onNavigateHeading}
              />
            </Box>

            <Box lang={lang} display="flex" flexDirection="column" gap={space[6]}>
              {cover}

              <Box ref={contentRef} minW={0}>
                {children}
              </Box>
            </Box>
          </Box>

          {/*
           * What follows the prose keeps the prose's measure below the rail, for the same reason
           * as the wrapper above: without it these sections ran the full width of the frame under
           * a centred, narrower article.
           */}
          {seriesContext || feedback || authorBlock || discussion || related ? (
            <Box
              width="100%"
              maxW={{ base: layout.articleMeasure, [layoutBreakpoints.readerRail]: 'none' }}
              mx={{ base: 'auto', [layoutBreakpoints.readerRail]: '0' }}
              display="flex"
              flexDirection="column"
              gap={space[6]}
            >
              {seriesContext}
              {feedback}
              {authorBlock}
              {discussion}
              {related}
            </Box>
          ) : null}
        </Box>
      </Box>
    </ContentContainer>
  )
})

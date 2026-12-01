/**
 * Home.
 *
 * Five runs, in the order a first-time reader meets them: what the site is, the
 * Signature story, what readers are reading, the latest writing, and Series
 * discovery. The Signature is the single most prominent piece of writing on the
 * page and is deliberately a different editorial object from the cards beneath
 * it - not a larger one.
 *
 * The latest list excludes the Signature, so nothing appears twice, and the
 * cards carry no "Lead blog" / "Recent blog" badges: the section above them
 * already says what they are. The most-read run is the one place a blog may
 * repeat: it is the backend's ranking, shown as given, and it loads and hides
 * itself so nothing here ever waits for it.
 *
 * A signed-in reader also gets the Latest / For you / Following tabs (`?feed=`) above the
 * Signature. On a personal tab the Signature and the grid are filled from that feed instead of the
 * latest list (same composition, same divider placement, page 1 of 10) and the Latest request
 * stands down; guests see the page exactly as described above.
 */

import { Box } from '@chakra-ui/react'
import { useEffect, useMemo, useState } from 'react'
import { FiArrowDown, FiArrowRight } from 'react-icons/fi'
import { useLocation } from 'react-router-dom'

import {
  ActionLink,
  COPY_MARKER,
  ContentContainer,
  EmptyState,
  ErrorState,
  Eyebrow,
  Grid,
  Heading,
  RetryAction,
  Reveal,
  Section,
  SignalTarget,
  Skeleton,
  Stack,
  Stagger,
  SynapseField,
  Text,
  Typeset,
  hierarchyContext,
  sentenceWrittenAt,
  synapseTiming,
  useMotionPolicy,
} from '../../../design-system'
import { layout } from '../../../theme/tokens'
import { BlogPostSummary, getBlogService } from '../../../core'
import type { LanguagePriority } from '../../../core/utils/language-priority'
import { useAuth } from '../../../context/AuthContext'
import { useLanguagePriority } from '../../../context/LanguagePriorityContext'
import { can } from '../../../core/authorization/authorization'
import HeroArchivePreview from '../components/HeroArchivePreview'
import MostReadSection from '../components/MostReadSection'
import StoryCard from '../components/StoryCard'
import { LanguageDivider, LanguageNotice } from '../../blog/components/LanguageDivider'
import { languageDividerPlacement } from '../../blog/languageDivider.logic'
import FeedTabs, { FeedPanel } from '../../feed/components/FeedTabs'
import {
  ChooseTopicsNotice,
  FeedEmptyState,
  FeedSignInPrompt,
} from '../../feed/components/FeedEmptyStates'
import { feedDividerInput, feedEmptyState, feedErrorCopy } from '../../feed/feedQuery.logic'
import { usePersonalFeed } from '../../feed/usePersonalFeed'
import { useFeedTab } from '../../feed/useFeedTab'
import SeriesShelf from '../../series/components/SeriesShelf'
import TopicRow from '../../topics/components/TopicRow'
import { usePublicTopics } from '../../topics/usePublicTopics'

/*
 * Ten: the Signature, then three full rows of three under "Keep reading". Nine
 * left the last row one card short.
 */
const POST_LIMIT = 10
const HERO_HEADLINE = 'Human stories, blogs, and thoughtful writing for curious readers.'
/** The words the page most wants read; they get the drawn rule. */
const HERO_EMPHASIS = 'curious readers.'
/** The eyebrow plus every word of the headline: what the field has to write. */
const HERO_ANCHOR_COUNT = 1 + HERO_HEADLINE.trim().split(/\s+/u).length
/** A full-width field has room for more thoughts than a plate. */
const HERO_DENSITY = 56
/** Where "Latest writing" lands: the run of Signature, recent blogs and Series. */
const LATEST_ANCHOR_ID = 'home-writing'
const LATEST_EYEBROW = 'Recent blogs'
const LATEST_HEADING = 'Keep reading beyond the latest post'
const FEED_EYEBROW = 'Your feed'
const FEED_HEADINGS = {
  'for-you': 'More for you',
  following: 'More from writers you follow',
} as const

const HomePage = () => {
  const location = useLocation()
  const [blogPosts, setBlogPosts] = useState<BlogPostSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadVersion, setReloadVersion] = useState(0)
  const { priority } = useLanguagePriority()
  /** What the backend applied to the loaded list. The divider follows this, never the request. */
  const [appliedPriority, setAppliedPriority] = useState<LanguagePriority | undefined>(undefined)
  const [grouped, setGrouped] = useState(false)
  const topics = usePublicTopics()
  const { user } = useAuth()
  /* A personal tab fills the Signature and the grid from its feed; Latest's request stands down. */
  const tab = useFeedTab()
  const personalTab = tab.feed === 'latest' ? null : tab.feed
  const personal = usePersonalFeed({
    feed: personalTab,
    page: 1,
    limit: POST_LIMIT,
    enabled: tab.personalReady,
    viewerId: tab.viewerId,
  })
  const feedSignedOut = personal.error?.kind === 'signed-out'
  const { endSession } = tab
  useEffect(() => {
    if (feedSignedOut) endSession()
  }, [feedSignedOut, endSession])
  const canWrite = can(user?.authorization, 'content:manage:own')
  const policy = useMotionPolicy()
  /*
   * The lede and reading anchor follow the sentence. The primary action
   * reveals independently on mount so decorative timing never delays navigation.
   */
  const afterHeadline = sentenceWrittenAt(HERO_ANCHOR_COUNT, synapseTiming(policy)) * 0.7

  useEffect(() => {
    if (!tab.latestReady) return undefined
    let cancelled = false

    const loadBlogPosts = async () => {
      setIsLoading(true)
      setLoadError(null)

      try {
        const summaries = await getBlogService().getPublishedArchivePosts({
          page: 1,
          limit: POST_LIMIT,
          languagePriority: priority,
        })

        if (!cancelled) {
          setBlogPosts(summaries.posts)
          setAppliedPriority(summaries.languagePriority)
          setGrouped(summaries.grouped === true)
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Error loading blog posts:', error)
          setBlogPosts([])
          setLoadError('The latest writing could not load right now.')
        }
      } finally {
        // The guard is what keeps this off an unmounted component; the request
        // settling is the only thing the skeletons were ever waiting for.
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadBlogPosts()

    return () => {
      cancelled = true
    }
  }, [location.pathname, priority, reloadVersion, tab.latestReady])

  const feedAnswer = personal.data
  const feedEmpty = personalTab
    ? feedEmptyState({
        feed: personalTab,
        personalized: feedAnswer?.personalized,
        hasFollows: feedAnswer?.hasFollows,
        total: feedAnswer?.total ?? 0,
      })
    : 'none'
  const shownPosts = personalTab ? (feedAnswer?.posts ?? []) : blogPosts
  const listLoading = personalTab ? personal.loading : isLoading
  const listError = personalTab
    ? personal.error
      ? feedErrorCopy(personal.error.kind)
      : null
    : loadError
  const retryList = personalTab ? personal.retry : () => setReloadVersion((value) => value + 1)
  const seeAllHref = personalTab ? `/blog?${new URLSearchParams({ feed: personalTab })}` : '/blog'
  const listEyebrow = personalTab ? FEED_EYEBROW : LATEST_EYEBROW
  const listHeading = personalTab ? FEED_HEADINGS[personalTab] : LATEST_HEADING

  const signaturePost = shownPosts[0]
  /*
   * Filtered by id rather than trusting position alone: the cover transition
   * (`horizon-blog-y2e.4.2`) gives the Signature cover and every card cover a
   * `view-transition-name` derived from the post id, and two elements on one
   * page sharing that name is a real bug the browser cannot recover from
   * gracefully. `slice(1)` already keeps the Signature post out of the grid
   * today; this makes that guarantee resilient to a future change in how
   * `blogPosts` is built rather than just to today's shape of it.
   */
  const latestPosts = shownPosts.slice(1).filter((post) => post.id !== signaturePost?.id)
  /*
   * The Signature is index 0 and "Keep reading" holds the rest, so the divider sits at the top
   * of that grid (index 1) or between two grids (index 2+). The notice goes above the Signature.
   */
  const languageDivider = useMemo(
    () =>
      languageDividerPlacement(
        personalTab && feedAnswer
          ? feedDividerInput({
              feed: personalTab,
              personalized: feedAnswer.personalized,
              echo: feedAnswer.languagePriority,
              posts: feedAnswer.posts,
              page: 1,
            })
          : {
              posts: personalTab ? [] : blogPosts,
              echo: appliedPriority,
              grouped,
              languageFiltered: false,
              page: 1,
            },
      ),
    [appliedPriority, blogPosts, feedAnswer, grouped, personalTab],
  )
  const dividerIndex = languageDivider.kind === 'divider' ? languageDivider.index : -1
  const dividerLanguage = languageDivider.kind === 'divider' ? languageDivider.language : 'en'
  const latestGroups =
    dividerIndex >= 2
      ? [latestPosts.slice(0, dividerIndex - 1), latestPosts.slice(dividerIndex - 1)]
      : [latestPosts]
  const latestLabels = hierarchyContext(listEyebrow, listHeading)
  const writeHref = canWrite ? '/blog-editor' : user ? `/profile/${user.username}` : '/register'
  const writeLabel = canWrite
    ? 'Write your next blog'
    : user
      ? 'View your profile'
      : 'Create an account'

  return (
    <>
      {/*
        The hero is the page itself for the first screen: the synapse field
        runs edge to edge under a transparent header, the copy sits in the
        content frame on top of it, and the field dissolves along its bottom
        edge and fades as the reader scrolls it away. The network writes the
        copy: the eyebrow and every word of the headline are anchors it sends
        a signal to, in order, and each appears when its signal lands; the emphasized
        phrase gets the rule. The lede follows the sentence; the CTA reveals
        immediately on mount. The field is weather, not content: hidden from
        assistive technology, never carrying text of its own, faint in a
        hand's width around the copy and full everywhere else.
      */}
      <SynapseField
        variant="canvas"
        as="header"
        density={HERO_DENSITY}
        minH={{
          base: `calc(100svh - ${layout.header.mobile})`,
          sm: `calc(100svh - ${layout.header.desktop})`,
        }}
      >
        <ContentContainer py={{ base: 6, md: 12 }}>
          <Stack gap={4} maxW={{ base: 'none', lg: '58%' }} {...{ [COPY_MARKER]: '' }}>
            <SignalTarget>
              <Eyebrow as="p">Horizon blog</Eyebrow>
            </SignalTarget>

            <Heading as="h1" recipe="display">
              <Typeset emphasis={HERO_EMPHASIS}>{HERO_HEADLINE}</Typeset>
            </Heading>

            <Stagger trigger="mount" initialDelay={afterHeadline} maxDelay={afterHeadline + 0.6}>
              <Text recipe="prose">
                Horizon is a quiet place to slow down, read something thoughtful, and publish work
                that feels intentional. Less noise, more clarity.
              </Text>
            </Stagger>

            <Reveal trigger="mount" duration="normal">
              <Stack
                direction="row"
                gap={3}
                collapseAt="sm"
                alignItems={{ base: 'flex-start', sm: 'center' }}
                flexWrap="wrap"
              >
                {/*
                  The page's one primary call to action, at button weight. It is
                  still a link - a destination, copyable, openable in a new tab -
                  and the fill, hover and focus come from the `primary` Button tone
                  rather than from colour and weight written on here.
                */}
                <ActionLink
                  to="/blog"
                  weight="primary"
                  iconEnd={<FiArrowRight aria-hidden="true" />}
                >
                  Explore the blog
                </ActionLink>
                <ActionLink to={writeHref} underline="hover" standalone color="text.secondary">
                  {writeLabel}
                </ActionLink>
              </Stack>
            </Reveal>

            <Stagger trigger="mount" initialDelay={afterHeadline} maxDelay={afterHeadline + 0.6}>
              <Text recipe="metadata" textTransform="uppercase" letterSpacing="wider">
                Read with focus. Publish with intent. Keep the blog human.
              </Text>
              {/*
                The quiet invitation to keep going. A real in-page link to the
                writing below, so it works without any script; the arrow moves
                the way the page will.
              */}
              <ActionLink
                href={`#${LATEST_ANCHOR_ID}`}
                standalone
                underline="hover"
                color="text.secondary"
                iconTravel="down"
                iconEnd={<FiArrowDown aria-hidden="true" />}
              >
                Latest writing
              </ActionLink>
            </Stagger>
          </Stack>
        </ContentContainer>
      </SynapseField>

      <ContentContainer
        id={LATEST_ANCHOR_ID}
        as="div"
        sx={{ scrollMarginTop: layout.header.desktop }}
      >
        <Section>
          {/*
          One run, so an absent section contributes no air. The Series shelf
          renders nothing at all when there is no Series to show, and a Section
          wrapped around it would still have reserved its own padding.
        */}
          <Stack gap={12}>
            {tab.showTabs ? <FeedTabs feed={tab.feed} onSelect={tab.select} /> : null}

            {tab.sessionEnded ? (
              <FeedSignInPrompt from={tab.sessionEnded.from} />
            ) : (
              <FeedPanel feed={tab.feed} active={tab.showTabs}>
                <Box>
                  {personalTab ? (
                    <ChooseTopicsNotice
                      visible={
                        feedEmpty === 'choose-topics-notice' && !personal.loading && !personal.error
                      }
                      onSaved={personal.refetch}
                    />
                  ) : null}
                  {/* A live region that stays mounted, so the notice is announced when its text arrives. */}
                  <LanguageNotice
                    language={
                      !listLoading &&
                      !listError &&
                      signaturePost &&
                      languageDivider.kind === 'notice'
                        ? languageDivider.language
                        : undefined
                    }
                  />
                  {listLoading ? (
                    <Stack gap={8}>
                      <Skeleton
                        shape={{ shape: 'media', aspectRatio: '16 / 10' }}
                        label="the latest writing"
                      />
                      <Grid columns={3} gap={8}>
                        {[0, 1, 2].map((index) => (
                          <Skeleton
                            key={`home-skeleton-${index}`}
                            shape={{ shape: 'media', aspectRatio: '16 / 9' }}
                          />
                        ))}
                      </Grid>
                    </Stack>
                  ) : listError ? (
                    <ErrorState
                      failedAction={personalTab ? 'load this list' : 'load the latest writing'}
                      detail={listError}
                      align="start"
                    >
                      <RetryAction
                        failedAction={personalTab ? 'load this list' : 'load the latest writing'}
                        onRetry={retryList}
                      />
                    </ErrorState>
                  ) : signaturePost ? (
                    /* The pattern draws its own "Signature" eyebrow; a second one here
               would be the duplicated hierarchy label this release removes. */
                    <Stack gap={6}>
                      <HeroArchivePreview post={signaturePost} />
                    </Stack>
                  ) : feedEmpty === 'no-follows' || feedEmpty === 'following-empty' ? (
                    <FeedEmptyState kind={feedEmpty} />
                  ) : (
                    <EmptyState
                      subject="published blogs"
                      nextAction={
                        canWrite
                          ? 'Publish the first blog and set the tone from the very beginning.'
                          : 'New writing appears here as it is published.'
                      }
                      align="start"
                    >
                      <ActionLink
                        standalone
                        to={canWrite ? '/blog-editor' : user ? '/blog' : '/register'}
                        underline="hover"
                        color="action.primary"
                        fontWeight="semibold"
                      >
                        {canWrite ? 'Start writing' : user ? 'Explore the blog' : 'Join Horizon'}
                      </ActionLink>
                    </EmptyState>
                  )}
                </Box>
              </FeedPanel>
            )}

            {/* Renders nothing until topics with blogs arrive; nothing here waits for it. */}
            <TopicRow topics={topics} heading="Browse by topic" />

            {/* Loads itself and renders nothing when there is no most-read list. */}
            <MostReadSection />

            {!listLoading && !listError && latestPosts.length > 0 ? (
              <Stack as="section" gap={6} aria-labelledby="home-latest-heading">
                <Reveal duration="reveal">
                  <Stack
                    direction="row"
                    gap={4}
                    collapseAt="sm"
                    justifyContent="space-between"
                    alignItems="flex-end"
                    flexWrap="wrap"
                  >
                    <Stack gap={2} minW={0}>
                      <Eyebrow as="p">{listEyebrow}</Eyebrow>
                      <Heading id="home-latest-heading" as="h2" recipe="sectionTitle">
                        {listHeading}
                      </Heading>
                    </Stack>
                    <ActionLink
                      standalone
                      to={seeAllHref}
                      underline="hover"
                      color="action.primary"
                      fontWeight="semibold"
                    >
                      See all blogs
                    </ActionLink>
                  </Stack>
                </Reveal>

                {dividerIndex === 1 ? <LanguageDivider language={dividerLanguage} /> : null}

                {latestGroups.map((group, groupIndex) => (
                  <Stack key={`home-latest-${groupIndex}`} gap={6}>
                    {groupIndex === 1 ? <LanguageDivider language={dividerLanguage} /> : null}
                    <Grid columns={3} gap={8}>
                      <Stagger>
                        {group.map((post) => (
                          <StoryCard key={post.id} post={post} sectionLabels={latestLabels} />
                        ))}
                      </Stagger>
                    </Grid>
                  </Stack>
                ))}
              </Stack>
            ) : null}

            <Reveal duration="reveal">
              <SeriesShelf />
            </Reveal>
          </Stack>
        </Section>
      </ContentContainer>
    </>
  )
}

export default HomePage

import { useEffect, useRef } from 'react'
import { Navigate } from 'react-router-dom'

import { useAuth } from '../../../../context/AuthContext'
import { can } from '../../../../core/authorization/authorization'
import type { PublicPostRecord } from '../../../../core/types/blog.types'
import {
  ActionLink,
  ContentContainer,
  Eyebrow,
  Heading,
  PanelLoading,
  Reveal,
  Section,
  ShareAction,
  Stack,
  Text,
} from '../../../../design-system'
import { SharedCardPreview } from '../components/SharedCardPreview'
import { publishedLinks, sharedCardFields } from '../publishedScreen.logic'
import { usePublishedPost } from '../usePublishedPost'

export interface PublishedViewProps {
  post: PublicPostRecord
  origin: string
  canViewAnalytics: boolean
  profilePath: string
}

/** The screen without its data, so it can be rendered as markup. */
export function PublishedView({ post, origin, canViewAnalytics, profilePath }: PublishedViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const links = publishedLinks(post, origin, canViewAnalytics)
  const fields = sharedCardFields(post, origin)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <ContentContainer>
      <Section density="compact">
        <Reveal trigger="mount">
          <Stack gap={8}>
            <Stack as="header" gap={3}>
              <Eyebrow as="p">Published</Eyebrow>
              <Heading as="h1" recipe="pageTitle" ref={headingRef} tabIndex={-1}>
                Your blog is live
              </Heading>
              <Text recipe="body">Readers can find it now. Share the link, or keep writing.</Text>
            </Stack>

            <Stack gap={3}>
              <Text recipe="metadata" id="published-link-label">
                Link to your blog
              </Text>
              <Text recipe="body" overflowWrap="anywhere" aria-labelledby="published-link-label">
                {links.publicUrl}
              </Text>
              <div>
                <ShareAction url={links.publicUrl} title={post.title} />
              </div>
            </Stack>

            <Stack as="section" gap={3} aria-labelledby="published-preview-title">
              <Heading as="h2" recipe="sectionTitle" id="published-preview-title">
                Preview when shared
              </Heading>
              <SharedCardPreview fields={fields} />
              <Text recipe="metadata">
                Networks draw their own cards; this is close to what they show.
              </Text>
            </Stack>

            <Stack direction="row" collapseAt="sm" gap={3} wrap="wrap">
              <ActionLink to={links.publicPath} weight="primary">
                View your blog
              </ActionLink>
              {links.analyticsPath ? (
                <ActionLink to={links.analyticsPath} weight="secondary">
                  See how it does
                </ActionLink>
              ) : null}
              <ActionLink to="/blog-editor" weight="secondary">
                Write another blog
              </ActionLink>
              <ActionLink to={profilePath} standalone>
                Back to your profile
              </ActionLink>
            </Stack>
          </Stack>
        </Reveal>
      </Section>
    </ContentContainer>
  )
}

export default function PublishedPage() {
  const { user } = useAuth()
  const published = usePublishedPost()
  const profilePath = user?.username ? `/profile/${encodeURIComponent(user.username)}` : '/'

  if (published.status === 'fallback') return <Navigate replace to={profilePath} />
  if (published.status === 'publish') {
    return <Navigate replace to={`/blog-editor/publish?id=${published.id}`} />
  }
  if (published.status === 'loading') {
    return (
      <ContentContainer>
        <Section>
          <PanelLoading task="your published blog" />
        </Section>
      </ContentContainer>
    )
  }

  return (
    <PublishedView
      post={published.post}
      origin={typeof window === 'undefined' ? '' : window.location.origin}
      canViewAnalytics={can(user?.authorization, 'analytics:read:own')}
      profilePath={profilePath}
    />
  )
}

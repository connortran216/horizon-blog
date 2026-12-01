import {
  Heading,
  MediaPlaceholder,
  ResponsiveImage,
  Stack,
  Surface,
  Text,
} from '../../../../design-system'
import { postCoverFrom } from '../../../blog/postSummary.presentation'
import { useResolvedCoverMedia } from '../../../media/useResolvedCoverImage'
import type { SharedCardFields } from '../publishedScreen.logic'

export interface SharedCardPreviewProps {
  fields: SharedCardFields
}

/**
 * Close to the card a network draws from the gateway's `og:` fields: cover, site host, title and
 * a 180-character excerpt. Networks draw their own, so the page says it is approximate.
 */
export function SharedCardPreview({ fields }: SharedCardPreviewProps) {
  const coverMedia = useResolvedCoverMedia(fields.coverRef)
  const cover = postCoverFrom(coverMedia, fields.title)

  return (
    <Surface
      as="article"
      depth="raised"
      padded={false}
      aria-label={`Shared card for ${fields.title}`}
    >
      {cover ? (
        <ResponsiveImage
          aspectRatio="1200 / 630"
          radius="container"
          src={cover.src}
          sources={cover.sources}
          sizes={cover.sizes}
          decorative
          task="the cover image"
        />
      ) : (
        <MediaPlaceholder variant="absent" caption={fields.title} aspectRatio="1200 / 630" />
      )}
      <Stack gap={2} p={4}>
        <Text recipe="metadata">{fields.host}</Text>
        <Heading as="h3" recipe="cardTitle" overflowWrap="anywhere">
          {fields.title}
        </Heading>
        {fields.excerpt ? <Text recipe="body">{fields.excerpt}</Text> : null}
      </Stack>
    </Surface>
  )
}

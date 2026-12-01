/**
 * The feature layer's map from a blog record to the design system's post
 * contract.
 *
 * `content.logic.ts` in the design system says why this file exists: a card
 * must not have to know whether the field is called `createdAt`, `published_at`
 * or `publishedAt`, and a pattern that reads three spellings will read a fourth
 * next quarter. The mapping happens once, here, and every post surface on Home
 * and the blog archive reads the result.
 *
 * It is a pure module on purpose. Cover resolution is a hook, so the resolved
 * media is passed in rather than fetched here, which keeps every decision in
 * this file testable without a DOM - the only kind of test this repository has.
 */

import {
  isTopicSlug,
  resolvePublicTagKey,
  toPublicPostPath,
  toPublicTagPath,
  toPublicTopicPath,
  type BlogPostSummary,
} from '../../core'
import { extractPreviewText } from '../../core'
import type { ImageSource, PostCoverImage, PostSummary } from '../../design-system'
import type { ResolvedMediaSource } from '../media/media.api'

export interface PostSummaryOptions {
  /** The `sizes` attribute for the cover, when the caller knows its columns. */
  readonly coverSizes?: string
  /** Drop the author from the metadata line - an author archive, for instance. */
  readonly withAuthor?: boolean
  /** Drop the topic kicker - a topic's own page, where every card shares it. */
  readonly withTopic?: boolean
}

/**
 * Width-descriptor candidates from a resolved media record.
 *
 * A variant with no URL or a non-positive width cannot appear in a `srcset` -
 * `0w` is invalid and the browser discards the whole attribute - so those are
 * dropped rather than passed through and left to fail silently in one browser.
 */
export function coverSourcesFrom(
  media: ResolvedMediaSource | undefined,
): readonly ImageSource[] | undefined {
  const sources = (media?.variants ?? [])
    .filter((variant) => Boolean(variant.url) && variant.width > 0)
    .map((variant) => ({ src: variant.url, width: variant.width }))

  return sources.length > 0 ? sources : undefined
}

/**
 * The narrowest usable variant, when one exists.
 *
 * `src` is what a browser without `srcset` support fetches - and what a
 * crawler or link-preview bot fetches too, since neither reads `srcset` at
 * all. `media.url` is the resolved record's canonical URL, which can be the
 * original, un-resized upload: correct as one of the picture's *sources*, but
 * the wrong choice as the one URL a `srcset`-blind fetch is guaranteed to
 * load. A 144px row thumbnail has no business shipping a multi-megabyte
 * original to any client that cannot pick a smaller one for itself, so the
 * smallest already-resized variant stands in as the fallback whenever one is
 * available.
 */
function narrowestVariantSrc(sources: readonly ImageSource[] | undefined): string | undefined {
  if (!sources || sources.length === 0) {
    return undefined
  }

  return sources.reduce((narrowest, source) =>
    source.width < narrowest.width ? source : narrowest,
  ).src
}

/**
 * The cover, or `null` when the post has none.
 *
 * `null` rather than an object with an empty `src`: the design system draws a
 * distinct absent state for a post that has no artwork, and that state is only
 * reachable when the cover is genuinely absent. An empty string would put the
 * frame into a failure it can never recover from.
 *
 * The alt text is the post's own title. A cover plate is the largest thing on a
 * card and it always carries meaning, so there is no decorative escape hatch
 * here - see `PostCoverImage` in the design system.
 */
export function postCoverFrom(
  media: ResolvedMediaSource | undefined,
  alt: string,
  sizes?: string,
): PostCoverImage | null {
  const rawUrl = media?.url?.trim() ?? ''

  if (rawUrl.length === 0) {
    return null
  }

  const sources = coverSourcesFrom(media)
  const src = narrowestVariantSrc(sources) ?? rawUrl

  return {
    src,
    ...(sources ? { sources } : {}),
    ...(sizes ? { sizes } : {}),
    alt,
  }
}

/**
 * The excerpt a card should show, or `null`.
 *
 * The excerpt wins, the subtitle stands in for it, and neither being present
 * means the card shows no excerpt at all. There is deliberately no filler
 * string: the phrase this page used to print - "Fresh thoughts are on the way."
 * - is an editorial promise the site has not made, and `DESIGN.md` forbids
 * invented content.
 */
export function postExcerptFrom(
  post: Pick<BlogPostSummary, 'excerpt' | 'subtitle'>,
): string | null {
  const preview = extractPreviewText(post.excerpt || post.subtitle || '').trim()

  return preview.length > 0 ? preview : null
}

/**
 * Each tag that can be a tag page mapped to it, keyed by the trimmed name the cards
 * print. The path is built from the tag's key; a name with no key gets no link.
 */
function tagHrefsFrom(tags: readonly string[]): Record<string, string> {
  const hrefs: Record<string, string> = {}
  for (const tag of tags) {
    const name = tag.trim()
    const key = resolvePublicTagKey(name)
    if (name && key !== undefined) hrefs[name] = toPublicTagPath(key)
  }

  return hrefs
}

/**
 * One blog record as the post patterns need it.
 *
 * Two facts are deliberately allowed to be absent rather than guessed. A post
 * with no reading estimate shows no reading time, where this page used to print
 * "1 min read" for everything it did not know; and a post with no excerpt shows
 * none. Both used to be invented, and an invented fact is worse than a shorter
 * card.
 */
export function toPostSummary(
  post: BlogPostSummary,
  media: ResolvedMediaSource | undefined,
  { coverSizes, withAuthor = true, withTopic = true }: PostSummaryOptions = {},
): PostSummary {
  return {
    id: String(post.id),
    href: toPublicPostPath(post.id),
    title: post.title,
    excerpt: postExcerptFrom(post),
    cover: postCoverFrom(media, post.title, coverSizes),
    tags: post.tags ?? [],
    tagHrefs: tagHrefsFrom(post.tags ?? []),
    topic:
      withTopic && post.topic && isTopicSlug(post.topic.slug)
        ? { name: post.topic.name, href: toPublicTopicPath(post.topic.slug) }
        : null,
    metadata: {
      author: withAuthor
        ? { name: post.author.username, avatarUrl: post.author.avatar ?? null }
        : null,
      publishedAt: post.createdAt,
      readingMinutes: post.readingTime ?? null,
      language: post.language ?? null,
      series: post.series
        ? {
            slug: post.series.slug,
            title: post.series.title,
            position: post.series.position,
            total: post.series.total,
          }
        : null,
    },
  }
}

/**
 * Topic pages sit at `/topics/<slug>`. A topic is addressed by its slug, which never
 * changes: lowercase ASCII letters and digits joined by single hyphens, at most 64
 * characters. The app and the SEO gateway both build and read that path, and the
 * API path of the topic detail, with these functions, so the two can never disagree.
 */

/** A topic page is listed in the sitemap from this many published posts. */
export const TOPIC_SITEMAP_MIN_POSTS = 1;

/** The longest slug the backend accepts (`topic=` past it is a 400). */
export const TOPIC_SLUG_MAX_LENGTH = 64;

const TOPIC_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export const isTopicSlug = (value) =>
  typeof value === 'string' && value.length <= TOPIC_SLUG_MAX_LENGTH && TOPIC_SLUG.test(value);

/**
 * @param {unknown} slug
 * @returns {string}
 */
export const toPublicTopicPath = (slug) => {
  if (!isTopicSlug(slug)) throw new RangeError('Topic slug is not a valid slug');
  return `/topics/${slug}`;
};

/**
 * The backend path of one topic's detail (`GET /topics/{slug}`).
 *
 * @param {unknown} slug
 * @returns {string}
 */
export const toTopicApiPath = (slug) => {
  if (!isTopicSlug(slug)) throw new RangeError('Topic slug is not a valid slug');
  return `/topics/${slug}`;
};

/**
 * Reads the still-encoded segment after `/topics/`. It is decoded once. A malformed
 * percent sequence, a NUL, a nested segment or anything that is not a slug once
 * lowercased is not a topic route, so the result is undefined rather than a thrown
 * URIError. `redirect` is true when the segment is not already the slug itself (a
 * case variant or a percent-encoded form), so the caller can send the reader to the
 * canonical path, which it builds from `slug` and never from the segment.
 *
 * @param {unknown} rawSegment
 * @returns {{ slug: string, redirect: boolean } | undefined}
 */
export const resolvePublicTopicSegment = (rawSegment) => {
  if (typeof rawSegment !== 'string') return undefined;
  let decoded;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return undefined;
  }
  if (decoded.includes('\0')) return undefined;
  const slug = decoded.toLowerCase();
  if (!isTopicSlug(slug)) return undefined;
  return { slug, redirect: rawSegment !== slug };
};

/**
 * The backend returns an empty list for a topic it does not know, but a backend
 * that predates the `topic` filter would return the whole archive. A result is the
 * topic's only when every post carries that topic. An empty list passes: whether
 * the topic has posts is decided by the total.
 *
 * @param {string} slug
 * @param {ReadonlyArray<{ topic?: { slug?: unknown } | null }> | undefined} posts
 * @returns {boolean}
 */
export const topicResultBelongsToTopic = (slug, posts) =>
  Array.isArray(posts) && posts.every((post) => post?.topic?.slug === slug);

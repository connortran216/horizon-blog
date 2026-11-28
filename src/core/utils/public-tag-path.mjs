/**
 * Tag pages sit at `/tags/<encoded name>`. The app and the SEO gateway both build
 * and read that path with these functions, so the two can never disagree about it.
 * Tag names are normalised by the backend, but they can still hold characters
 * that need encoding (non-ASCII letters, `+`, `#`, `/`, `%`).
 */

/** A tag page is listed in the sitemap, and indexed, from this many published posts. */
export const TAG_SITEMAP_MIN_POSTS = 3;

/**
 * @param {unknown} name
 * @returns {string}
 */
export const toPublicTagPath = (name) => {
  const tag = String(name ?? '').trim();
  if (!tag) throw new RangeError('Tag name must not be empty');
  return `/tags/${encodeURIComponent(tag)}`;
};

/**
 * Reads the still-encoded segment after `/tags/`. A malformed percent sequence,
 * an empty or blank name, or a NUL is not a tag route, so the result is
 * undefined rather than a thrown URIError.
 *
 * @param {unknown} segment
 * @returns {string | undefined}
 */
export const decodePublicTagSegment = (segment) => {
  if (typeof segment !== 'string') return undefined;
  let tag;
  try {
    tag = decodeURIComponent(segment);
  } catch {
    return undefined;
  }
  if (!tag.trim() || tag.includes('\0')) return undefined;
  return tag;
};

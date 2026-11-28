/**
 * Tag pages sit at `/tags/<encoded name>`. The app and the SEO gateway both build
 * and read that path with these functions, so the two can never disagree about it.
 * Tag names are normalised by the backend, but they can still hold characters
 * that need encoding (non-ASCII letters, `+`, `#`, `/`, `%`).
 */

/** A tag page is listed in the sitemap, and indexed, from this many published posts. */
export const TAG_SITEMAP_MIN_POSTS = 3;

/** The longest tag name the backend accepts (`max=50` on create and update). */
export const TAG_NAME_MAX_LENGTH = 50;

const FILLER = /[\u034f\u115f\u1160\u3164\u2800]/gu;
const INVISIBLE = /\p{Cf}/gu;
const CONTROL_NOT_SPACE = /(?!\p{White_Space})\p{Cc}/gu;
const WHITESPACE_RUN = /\p{White_Space}+/u;

/** Go's `unicode.ToLower` maps one rune to one rune; `\u0130` is the only case JS maps to two. */
const lowerRune = (rune) => {
  if (rune === '\u0130') return 'i';
  const lowered = rune.toLowerCase();
  return Array.from(lowered).length === 1 ? lowered : rune;
};

/**
 * The tag key: a port of the backend's `tagname.Normalize`. It drops filler,
 * format (Cf) and non-space control characters, applies NFC, lowercases one rune
 * at a time, applies NFC again, trims, and turns each run of whitespace into one
 * hyphen. The backend matches tags by this key, so it is the tag's canonical name.
 *
 * @param {unknown} name
 * @returns {string}
 */
export const normalizeTagKey = (name) => {
  const cleaned = String(name ?? '')
    .replace(FILLER, '')
    .replace(INVISIBLE, '')
    .replace(CONTROL_NOT_SPACE, '');
  const lowered = Array.from(cleaned.normalize('NFC'), lowerRune).join('').normalize('NFC');
  return lowered.split(WHITESPACE_RUN).filter(Boolean).join('-');
};

/**
 * The key of a tag name that can be a tag page, or undefined. A name with no key
 * is nothing, a comma would make the backend read an OR list, and a name past the
 * backend's limit cannot exist; none of them is worth a backend request.
 *
 * @param {unknown} name
 * @returns {string | undefined}
 */
export const resolvePublicTagKey = (name) => {
  const raw = String(name ?? '');
  if (raw.includes(',') || Array.from(raw).length > TAG_NAME_MAX_LENGTH) return undefined;
  return normalizeTagKey(raw) || undefined;
};

/**
 * The backend ignores a tag name it cannot resolve and returns the whole
 * archive, so a result is the tag's only when it has a post and every post
 * carries a tag with the requested key.
 *
 * @param {string} key
 * @param {ReadonlyArray<{ tags?: ReadonlyArray<string | { name?: unknown }> }> | undefined} posts
 * @returns {boolean}
 */
export const tagResultBelongsToTag = (key, posts) =>
  Array.isArray(posts) &&
  posts.length > 0 &&
  posts.every(
    (post) =>
      Array.isArray(post?.tags) &&
      post.tags.some(
        (tag) => normalizeTagKey(typeof tag === 'string' ? tag : tag?.name) === key,
      ),
  );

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

import { createPublicIdCodec } from './public-id-codec.mjs';

const CODE_PREFIX = 'a';
const FALLBACK_NAME_SLUG = 'author';
const NAME_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEGACY_ID_PATTERN = /^[1-9]\d*$/;

// These constants are part of the permanent public URL contract. This reversible
// permutation obscures sequential IDs; it is not encryption or access control.
// They differ from the post constants and the prefix differs from `p`, so a post
// code never decodes as an author code.
const MULTIPLIER = 5559060566555523n;
const MULTIPLIER_INVERSE = 6342838788205355n;
const OFFSET = 2305843009213693n;

/**
 * The largest user id the database can hold. It mirrors the id column type
 * (Postgres int4), so a larger number can never be an author: the backend answers
 * 500, not 404, for a profile lookup with one. Routes and paths above it are not
 * author routes; the codec itself stays general because the post codec shares it.
 */
export const MAX_AUTHOR_ID = 2147483647;
const MAX_AUTHOR_ID_BIG = BigInt(MAX_AUTHOR_ID);

const authorCodec = createPublicIdCodec({
  prefix: CODE_PREFIX,
  label: 'Author ID',
  multiplier: MULTIPLIER,
  inverse: MULTIPLIER_INVERSE,
  offset: OFFSET,
});

/**
 * @param {number | string | bigint} authorId
 * @returns {string}
 */
export const encodePublicAuthorId = (authorId) => authorCodec.encode(authorId);

/**
 * @param {unknown} code
 * @returns {string | undefined}
 */
export const decodePublicAuthorCode = (code) => authorCodec.decode(code);

/**
 * The name part of an author URL: diacritics stripped, then lowercase ASCII words
 * joined by hyphens. The app and the SEO gateway both use this one function, so
 * the two can never disagree about the canonical name part.
 *
 * @param {unknown} name
 * @returns {string}
 */
export const slugifyAuthorName = (name) =>
  String(name || '')
    // NFD does not decompose the Vietnamese d with stroke, so map it first.
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * The name part as it was built before diacritics were stripped. Old links for
 * accented names carry this spelling, so legacy matching still accepts it.
 *
 * @param {unknown} name
 * @returns {string}
 */
export const legacyAuthorSlug = (name) =>
  String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export const isLegacyAuthorSlug = (value) =>
  typeof value === 'string' && NAME_SLUG_PATTERN.test(value);

/**
 * @param {number | string | bigint} authorId
 * @param {unknown} [name]
 * @returns {string}
 */
export const toPublicAuthorPath = (authorId, name) => {
  const code = encodePublicAuthorId(authorId);
  if (BigInt(authorId) > MAX_AUTHOR_ID_BIG) {
    throw new RangeError(`Author ID must not exceed ${MAX_AUTHOR_ID}`);
  }
  return `/authors/${slugifyAuthorName(name) || FALLBACK_NAME_SLUG}-${code}`;
};

/**
 * @typedef {{ form: 'legacy-id', id: string }
 *   | { form: 'code', id: string, nameSlug: string, fallbackSlug: string }
 *   | { form: 'legacy-slug', slug: string }} AuthorRouteSegment
 */

/**
 * Reads the segment after `/authors/`. Order matters:
 *  1. a bare positive integer is a legacy id;
 *  2. the text after the LAST hyphen is tried as a code (hyphens inside the name
 *     are safe because only the last token is read);
 *  3. otherwise a lowercase slug is a legacy name slug;
 *  4. anything else is not an author route.
 *
 * A decoded id is a candidate only. About one lowercase 10-letter word in five
 * starting with `a` decodes, so a legacy slug such as `john-alexanders` can look
 * like a code. Every such accidental id is above MAX_AUTHOR_ID in practice and is
 * read as a legacy slug here. Callers must still treat a 400/404 for an in-range
 * decoded id as "try `fallbackSlug` as a legacy slug". The residual risk is that
 * the accidental id belongs to a real user, about users / 2^53, and is accepted.
 *
 * @param {unknown} rawSegment
 * @returns {AuthorRouteSegment | undefined}
 */
export const parseAuthorRouteSegment = (rawSegment) => {
  if (typeof rawSegment !== 'string') return undefined;
  const segment = rawSegment.replace(/\/+$/, '');

  if (LEGACY_ID_PATTERN.test(segment)) {
    if (BigInt(segment) > MAX_AUTHOR_ID_BIG) return undefined;
    return { form: 'legacy-id', id: segment };
  }

  const split = segment.lastIndexOf('-');
  if (split > 0) {
    const nameSlug = segment.slice(0, split);
    const id = NAME_SLUG_PATTERN.test(nameSlug)
      ? decodePublicAuthorCode(segment.slice(split + 1))
      : undefined;
    // A decoded id outside the database range is not a code, so the segment is
    // read as a legacy slug below.
    if (id && BigInt(id) <= MAX_AUTHOR_ID_BIG) return { form: 'code', id, nameSlug, fallbackSlug: segment };
  }

  if (isLegacyAuthorSlug(segment)) return { form: 'legacy-slug', slug: segment };

  return undefined;
};

/**
 * The canonical path (with the query string carried through unchanged) when the
 * requested segment is not already the canonical segment, otherwise undefined.
 *
 * @param {string} segment
 * @param {number | string | bigint} authorId
 * @param {unknown} name
 * @param {string} [search]
 * @returns {string | undefined}
 */
export const authorCanonicalRedirect = (segment, authorId, name, search = '') => {
  const canonicalPath = toPublicAuthorPath(authorId, name);
  const requested = typeof segment === 'string' ? segment.replace(/\/+$/, '') : segment;
  if (`/authors/${requested}` === canonicalPath) return undefined;
  return `${canonicalPath}${search}`;
};

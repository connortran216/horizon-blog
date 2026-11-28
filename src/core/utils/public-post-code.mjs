import { createPublicIdCodec } from './public-id-codec.mjs';

const CODE_PREFIX = 'p';

// These constants are part of the permanent public URL contract. This reversible
// permutation obscures sequential IDs; it is not encryption or access control.
const MULTIPLIER = 6364136223846793n;
const MULTIPLIER_INVERSE = 700485613720761n;
const OFFSET = 1442695040888963n;

const postCodec = createPublicIdCodec({
  prefix: CODE_PREFIX,
  label: 'Post ID',
  multiplier: MULTIPLIER,
  inverse: MULTIPLIER_INVERSE,
  offset: OFFSET,
});

/**
 * @param {number | string | bigint} postId
 * @returns {string}
 */
export const encodePublicPostId = (postId) => postCodec.encode(postId);

/**
 * @param {unknown} code
 * @returns {string | undefined}
 */
export const decodePublicPostCode = (code) => postCodec.decode(code);

/**
 * @param {number | string | bigint} postId
 * @returns {string}
 */
export const toPublicPostPath = (postId) => `/blog/${encodePublicPostId(postId)}`;

/**
 * @typedef {{ id: string, canonicalPath: string, legacy: boolean }} PublicPostRoute
 */

/**
 * @param {unknown} segment
 * @returns {PublicPostRoute | undefined}
 */
export const resolvePublicPostRouteSegment = (segment) => {
  if (typeof segment !== 'string') return undefined;

  if (/^[1-9]\d*$/.test(segment)) {
    try {
      const canonicalPath = toPublicPostPath(segment);
      return { id: segment, canonicalPath, legacy: true };
    } catch {
      return undefined;
    }
  }

  const id = decodePublicPostCode(segment);
  return id ? { id, canonicalPath: toPublicPostPath(id), legacy: false } : undefined;
};

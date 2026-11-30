/**
 * Where a post was first published, as the reader and the SEO gateway may show it.
 *
 * Plain ESM, shared with `scripts/seo` the way `public-post-code.mjs` is, so the app and the
 * gateway apply one rule. The stored value is writer-supplied (an import records it) and never
 * trusted: only an absolute http(s) address without user info, of at most 2048 characters, passes.
 */

export const ORIGINAL_URL_MAX_LENGTH = 2048;

/**
 * @param {unknown} value
 * @returns {{ href: string, host: string } | null}
 */
export const originalSourceFrom = (value) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > ORIGINAL_URL_MAX_LENGTH) {
    return null;
  }
  // The URL parser silently drops tabs and line breaks and trims spaces; a stored value that
  // contains them is not an address this site vouches for.
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return null;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.hostname === '') return null;

  return { href: url.href, host: url.hostname.replace(/^www\./, '') };
};

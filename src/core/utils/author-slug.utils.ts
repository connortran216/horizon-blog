/**
 * Legacy author-slug resolution.
 *
 * The canonical author URL is `/authors/{name-slug}-{code}` and the code alone
 * identifies the author (`public-author-code.mjs`). The older forms,
 * `/authors/{name-slug}` and `/authors/{id}`, keep working and redirect to the
 * canonical URL.
 *
 * An old name slug has no endpoint behind it - there is no author slug in the
 * database and `GET /users/{id}` takes an integer id only - so it is resolved by
 * scanning the published post list and taking the id off the first post whose
 * author name slugifies to it. The SEO gateway resolves old links the same way.
 * Two authors whose names slugify alike are indistinguishable here, which is
 * exactly why new links carry the code.
 *
 * Old links for accented names were built without stripping diacritics, so both
 * the current slug and the old spelling are accepted.
 */

import { legacyAuthorSlug, slugifyAuthorName } from './public-author-code.mjs'

export { slugifyAuthorName }

export interface AuthorSlugCandidate {
  readonly id?: number
  readonly name?: string
}

/**
 * The id of the first candidate whose name slugifies to `slug`, or `''`.
 *
 * First rather than only: the post list is ordered, and picking the first match
 * makes the answer stable across pages instead of depending on how far the scan
 * happened to get.
 */
export const matchAuthorIdBySlug = (
  slug: string,
  candidates: readonly AuthorSlugCandidate[],
): string => {
  if (!slug) {
    return ''
  }

  const match = candidates.find(
    (candidate) =>
      typeof candidate.id === 'number' &&
      Number.isInteger(candidate.id) &&
      candidate.id > 0 &&
      Boolean(candidate.name) &&
      (slugifyAuthorName(candidate.name) === slug || legacyAuthorSlug(candidate.name) === slug),
  )

  return match ? String(match.id) : ''
}

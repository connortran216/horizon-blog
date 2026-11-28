# Spec: E0-FE-05 — Author URLs carry a code derived from the user id

## Metadata
- Epic / Bundle: E0 / B0-FE-3 `public-urls`
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations. The approach (a code computed from the id, like post codes, no schema change) was agreed with the owner on 2026-11-27.
- Ambiguity: not scored
- Status: pending approval

## Goal
Two authors with the same display name each have their own public page. The author URL identifies the author by a code, and the name in the URL is only for readability.

## Why
`/authors/:authorName` resolves an author by slugifying display names and taking the first match (`src/core/utils/author-slug.utils.ts:46-52`). Once anyone can sign up, same-name authors collide and the second one is unreachable.

## Decisions
- Canonical form: `/authors/{name-slug}-{code}`.
- The code is a reversible encoding of the numeric user id, built the same way as public post codes (`src/core/utils/public-post-code.mjs`): fixed-length, non-sequential, no storage. It uses its own prefix and its own constants so a post code can never be read as an author code. The constants become part of the permanent URL contract.
- The code alone identifies the author. A wrong or outdated name part redirects to the canonical URL for that code.
- Old forms keep working and redirect to the canonical URL: `/authors/{name-slug}` (current behaviour, first match) and `/authors/{numeric-id}`.
- Every link to an author in the app is generated in the canonical form.
- SEO gateway (`scripts/seo`): canonical, JSON-LD (`Person`, `ProfilePage`), sitemap and feed use the canonical form; old forms answer with a permanent redirect.
- A name with no usable slug characters falls back to a fixed word before the code.

## Constraints
- No backend or schema change; the API keeps numeric ids.
- The codec is shared by the app and the gateway, as the post codec is.
- `/profile/:username` (the signed-in workspace) is not changed.
- This is not access control; it only hides sequential ids.

## Non-Goals
- Unique nicknames.
- Changing how the author page loads its posts (E0-FE-09).

## Acceptance Criteria
- [ ] AC1 — Encode/decode round-trips for ids across the supported range; an invalid code decodes to nothing; a post code is rejected as an author code. Property-style tests as for post codes.
- [ ] AC2 — Two authors with the same name get different URLs, and each URL opens the right author.
- [ ] AC3 — A canonical URL with a wrong name part redirects to the correct canonical URL.
- [ ] AC4 — `/authors/{name-slug}` and `/authors/{id}` redirect to the canonical URL; an unknown author shows the existing not-found state.
- [ ] AC5 — Every author link the app renders today (the post header) uses the canonical form; no new author links are added.
- [ ] AC6 — Gateway: canonical, JSON-LD and sitemap use the canonical form; old forms return a permanent redirect.
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn build` pass.

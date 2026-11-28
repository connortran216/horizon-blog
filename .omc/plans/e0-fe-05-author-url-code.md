# Plan: E0-FE-05 — Author URLs carry a code derived from the user id

Spec: `.omc/specs/deep-interview-e0-fe-05-author-url-code.md`. Bundle B0-FE-3 `public-urls`, first of 05 -> 09 -> 06.

## Requirements Summary
- Canonical author URL becomes `/authors/{name-slug}-{code}`; the code is a reversible, fixed-length encoding of the numeric user id, own prefix and constants, no storage.
- The code alone identifies the author; a wrong name part, `/authors/{slug}` and `/authors/{id}` redirect to the canonical URL (app: replace navigation; gateway: 301).
- Every author link in the app and every gateway canonical / JSON-LD / sitemap entry uses the canonical form.
- Codec shared by app and `scripts/seo`, like `src/core/utils/public-post-code.mjs`. No backend change; `/profile/:username` untouched.

## Acceptance Criteria
1. AC1 — Encode/decode round-trips for ids across the supported range; an invalid code decodes to nothing; a post code is rejected as an author code. Property-style tests as for post codes.
2. AC2 — Two authors with the same name get different URLs, and each URL opens the right author.
3. AC3 — A canonical URL with a wrong name part redirects to the correct canonical URL.
4. AC4 — `/authors/{name-slug}` and `/authors/{id}` redirect to the canonical URL; an unknown author shows the existing not-found state.
5. AC5 — All author links rendered by the app use the canonical form (post header, cards, comments, profile).
6. AC6 — Gateway: canonical, JSON-LD and sitemap use the canonical form; old forms return a permanent redirect.
7. AC7 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn build` pass.

## Implementation Steps
- [ ] 0. Codec contract, permanent; pin it in tests (AC1, AC2):
- Prefix `a` (post codec uses `p`, `public-post-code.mjs:1`). Payload 9 base62 chars, same alphabet, arithmetic modulo 2^53 (`public-post-code.mjs:2-6`).
- `MULTIPLIER = 5559060566555523n` (odd, < 2^53), `MULTIPLIER_INVERSE = 6342838788205355n`, `OFFSET = 2305843009213693n`. Verified `MULTIPLIER * MULTIPLIER_INVERSE mod 2^53 == 1` with Python `pow(m, -1, 1 << 53)`; the post codec's pair (`:11-12`) checked the same way. All three differ from the post constants (`:11-13`).
- Vectors: id 1 -> `aa1K2Lroie`, 2 -> `aKEBcbbuWx`, 42 -> `a7K6v8jah9`, 1000 -> `aHyOU1vxY5`, `Number.MAX_SAFE_INTEGER` -> `aQLu4cQARu`.
- Name slug: one shared `slugifyAuthorName` (NFD + strip diacritics, then the current rules). Empty result -> fixed word `author`. Today the app (`author-slug.utils.ts:24-30`, no NFD) and gateway (`urls.mjs:40-48`, NFD) disagree for names like "Cảnh"; with a name check in the redirect that would loop, so one function serves both.
- Parse `segment` (after `/authors/`, trailing slash stripped), in this order:
  1. `/^[1-9]\d*$/` -> `{ form: 'legacy-id', id }`.
  2. Split at the LAST `-`: `name = before`, `code = after`. If `name` matches `/^[a-z0-9]+(-[a-z0-9]+)*$/` and `decodePublicAuthorCode(code)` returns an id -> `{ form: 'code', id, nameSlug: name, fallbackSlug: segment }`. Hyphens inside the name are safe because only the last token is read.
  3. Else, if `segment` matches the slug regex -> `{ form: 'legacy-slug', slug: segment }`.
  4. Else -> `undefined` (not found).
- A decoded id is a candidate only: if the profile lookup for it answers 400/404 and `fallbackSlug` matches the slug regex, resolve `fallbackSlug` as a legacy slug. This covers legacy slugs whose last word happens to decode (any lowercase 10-char word starting with `a`, e.g. `john-alexanders`).
- Canonical: `toPublicAuthorPath(id, name) = /authors/${slugifyAuthorName(name) || 'author'}-${encodePublicAuthorId(id)}`. Redirect only when the path segment differs from the canonical segment; the query string is carried through unchanged (no 301 for `?utm_*`; noindex stays with `noindexForQuery`, `urls.mjs:57-64`).
- Legacy slug matching (`matchAuthorIdBySlug`) accepts both the new NFD slug and the old non-NFD slug, so old links for accented names still resolve.
- [ ] 1. `src/core/utils/public-id-codec.mjs` (new): `createPublicIdCodec({ prefix, multiplier, inverse, offset })` returning `{ encode, decode }`, the body lifted from `public-post-code.mjs:15-94` unchanged. `public-post-code.mjs` keeps its exports and constants and delegates to it; existing vectors (`public-post-code.test.ts:11-14`) must stay green (AC1).
- [ ] 2. `src/core/utils/public-author-code.mjs` (new): constants above; `encodePublicAuthorId`, `decodePublicAuthorCode`, `slugifyAuthorName` (moved here), `toPublicAuthorPath(id, name)`, `parseAuthorRouteSegment(segment)`, `isLegacyAuthorSlug`. Export from `src/core/index.ts:26` next to the post codec (AC1, AC2).
  - Test `src/core/utils/public-author-code.test.ts`: `keeps stable vectors for permanent author links`; `round trips supported author id %s` (it.each 1, 2, 42, 1000, 2^31, MAX_SAFE_INTEGER plus 200 seeded random ids); `rejects malformed or non-canonical code %s`; `rejects every post code as an author code` (it.each over `encodePublicPostId` of the same ids); `parses a hyphenated name and keeps the last token as the code`; `treats a bare numeric segment as legacy id`; `treats a lowercase slug as legacy slug`; `keeps a fallback slug when the last word decodes by accident` (`john-alexanders`); `falls back to "author" for a name with no slug characters`; `gives same-name authors different paths` (AC2).
- [ ] 3. `src/core/utils/author-slug.utils.ts`: re-export `slugifyAuthorName` from the shared module (single definition); keep `matchAuthorIdBySlug` (legacy resolution); delete `authorIdFromRouteParam` (`:42-43`), replaced by `parseAuthorRouteSegment`. Update `author-slug.utils.test.ts` (add `strips diacritics like the gateway`).
- [ ] 4. `src/features/blog/blog.utils.ts:68-76` `getAuthorArchivePath(id, name)` -> `toPublicAuthorPath`; returns `null` without a numeric id as today. Only caller with an author href: `BlogDetailPage.tsx:92` -> `BlogReaderFrame.tsx:341-353` (AC5). Test in `src/features/blog/blog.utils.test.ts` (new): `builds the canonical author path`, `returns null without an id`. Update `BlogReaderFrame.test.tsx` expected href.
- [ ] 5. `src/features/authors/useAuthorArchive.ts:88-129`: replace `authorIdFromRouteParam` + `resolveAuthorIdBySlug` with `parseAuthorRouteSegment(authorName)`; `code` / `legacy-id` -> id directly, `legacy-slug` -> `resolveAuthorIdBySlug`; on 400/404 from `getPublicAuthorProfile` for a `code` with `fallbackSlug`, retry once as legacy slug. After the profile loads, `navigate(toPublicAuthorPath(id, profile.name) + search, { replace: true })` when the segment differs (same pattern as `useBlogPostDetail.ts:26-32`). The decision is a pure `authorCanonicalRedirect(segment, id, name, search)` in `public-author-code.mjs`, with DOM-free tests in step 2: `redirects only when the segment differs`, `carries the query through`. Unparseable -> existing 404 `mapPageError` state (AC3, AC4). Test `src/features/authors/useAuthorArchive.test.tsx` (new; `// @vitest-environment jsdom` + `createRoot`/`act` harness in `MemoryRouter`, service mocked, as `BlogDetailPage.isolation.test.tsx:1-22`; no Testing Library in the repo): `loads the author named by the code`, `redirects a wrong name part to the canonical path`, `redirects a legacy slug`, `redirects a legacy numeric id`, `keeps ?page on redirect`, `falls back to slug resolution when the decoded id is unknown`, `shows not found for an unknown author`, `opens each of two same-name authors by code` (AC2-AC4).
- [ ] 6. Fixtures: `src/design-system/patterns/posts/fixtures.ts:35`, `src/design-system/patterns/series/fixtures.ts:32` -> canonical-shaped sample hrefs. Guard test `src/core/utils/public-author-code.test.ts` > `no source file builds an author path by hand` (reads `src/**/*.{ts,tsx}` except the codec, fails on a `` `/authors/${ `` template) (AC5).
- [ ] 7. Gateway classification `scripts/seo/urls.mjs:186-201`: re-export the author codec like the post codec (`:2-14`); match `^/authors/([^/]+)/?$` (the old regex is lowercase-only and would reject the mixed-case code), run `parseAuthorRouteSegment`; return `{ kind: 'author', form, id?, slug?, nameSlug?, fallbackSlug?, page, indexing, canonicalPath: undefined }` (canonical is known only after the name is fetched). Tests in `urls.test.mjs`: `classifies a coded author route`, `classifies legacy slug and numeric author routes`, `rejects malformed author segments` (update `:58-63`, `:128`) (AC6).
- [ ] 8. `scripts/seo/backend.mjs`: add `author.path = toPublicAuthorPath(id, name)` in `normalizePost` (`:60-64`) and `normalizePostSummary` (`:102-107`); replace `getAuthorBySlug` (`:382-410`) with `resolveAuthor(policy)` (id from code or numeric; slug via existing scan, `:384-385`; code-fallback when the profile answers 400 or 404, both non-transient in `requestJson` `:247-262`; a 400 left uncaught would become 503 in `server.mjs` catch `:397`, so map it to 404 when no fallback applies) and `getAuthorById(id, { page, limit })` returning `{ id, name, slug, path, bio, avatarUrl, posts, page, limit, total }`. Tests in `backend.test.mjs`: `resolves an author by code`, `falls back to the slug scan when the coded id is unknown`, `separates two authors with the same name`.
- [ ] 9. `scripts/seo/server.mjs:338-367` and request handler `:613-617`: for `kind === 'author'`, resolve, compute `canonicalPath = pagePath(author.path, page)`; if the requested path segment differs from `author.path` -> `redirectResponse(..., 301)` to `author.path` plus the original query string unchanged (existing helper `:154`, used for `legacy-article` `:614-615`); otherwise render with `canonicalPath`, prev/next from `author.path`. Unknown -> 404 via `BackendError`. Tests in `server.test.mjs`: `serves the coded author page with its canonical link`, `301s a wrong name part`, `301s legacy slug and numeric author URLs`, `404s an unknown author code` (AC3, AC4, AC6).
- [ ] 10. `scripts/seo/metadata.mjs:43,126,186`, `render.mjs:28,140,163`, `feeds.mjs:85-110`: use `post.author.path` / `author.path`; sitemap groups by `author.id`, not slug. `config.mjs:31`: add `authorUserId` and derive the publisher `@id` path (`metadata.mjs:43,99,153`) and the `primaryAuthor` check (`:187`) from `toPublicAuthorPath(authorUserId, authorName)`. RSS carries no author URL; nothing to change there. Update `metadata.test.mjs:111-138`, `render.test.mjs:38,76-77`, `feeds.test.mjs:58,94-101`; add `feeds.test.mjs` > `lists same-name authors as two canonical author URLs` (AC6).
- [ ] 11. Docs: `docs/agent-guides/project-reference.md` route line `/authors/:authorName` -> canonical form and legacy redirects; rewrite the header comment of `author-slug.utils.ts:1-22`.

## Files Touched
src/core/utils/public-id-codec.mjs (new); src/core/utils/public-author-code.mjs (new); src/core/utils/public-author-code.test.ts (new); src/core/utils/public-post-code.mjs; src/core/index.ts; src/core/utils/author-slug.utils.ts; src/core/utils/author-slug.utils.test.ts; src/features/blog/blog.utils.ts; src/features/blog/blog.utils.test.ts (new); src/features/blog/components/BlogReaderFrame.test.tsx; src/features/authors/useAuthorArchive.ts; src/features/authors/useAuthorArchive.test.tsx (new); src/design-system/patterns/posts/fixtures.ts; src/design-system/patterns/series/fixtures.ts; scripts/seo/urls.mjs; scripts/seo/urls.test.mjs; scripts/seo/backend.mjs; scripts/seo/backend.test.mjs; scripts/seo/server.mjs; scripts/seo/server.test.mjs; scripts/seo/metadata.mjs; scripts/seo/metadata.test.mjs; scripts/seo/render.mjs; scripts/seo/render.test.mjs; scripts/seo/feeds.mjs; scripts/seo/feeds.test.mjs; scripts/seo/config.mjs; docs/agent-guides/project-reference.md

## Patterns to Follow
- Codec and route-segment resolution: `src/core/utils/public-post-code.mjs:64-127`; vector and rejection tests `public-post-code.test.ts:10-40`.
- Shared `.mjs` import from the gateway: `scripts/seo/urls.mjs:2-14`.
- Client canonical redirect: `src/features/blog/useBlogPostDetail.ts:17-32`.
- Gateway permanent redirect: `scripts/seo/server.mjs:154,614-617`.
- Status-aware not-found state: `useAuthorArchive.ts:34-62`, `AuthorArchivePage.tsx:85-92`.

## Risks
- Accidental decode: a legacy slug whose last word is a 10-char lowercase token starting with `a` decodes about 2/3 of the time. Mitigation: profile 400/404 -> fall back to the slug. Residual: the decoded id hits a real user with odds of about users / 2^53 (~1e-12 for 10k users). Accepted; documented in the module.
- Unverified backend behaviour: the fallback assumes `/users/{huge id}/public-profile` answers 400/404. If it answers 5xx the fallback never fires and the page shows the error state. Mitigation: the owner checks one absurd id on production before merge; a test pins the 400 and 404 paths.
- NFD slug change: old links for accented names used the non-NFD slug. Mitigation: legacy matching accepts both forms (test `resolves an accented legacy slug in both spellings`).
- `BlogReaderFrame.test.tsx` is edited by 05 (author href) and 06 (tag links): do 05 first.
- Slug drift between app and gateway causing redirect loops. Mitigation: one `slugifyAuthorName` in the shared `.mjs`; test `strips diacritics like the gateway`.
- Permanent constants: a later edit breaks every published author URL. Mitigation: pinned vectors and a comment as on `public-post-code.mjs:9-10`.
- Refactoring the post codec into a factory could change post codes. Mitigation: post vectors stay unchanged and are run first.
- Gateway redirect needs a backend call (name lookup) before answering; a backend outage becomes 503, not a wrong redirect. Existing behaviour for author pages.
- Files shared across the bundle (do in order 05 -> 09 -> 06; each later ticket rebases on the earlier one, nothing edited twice for the same purpose): `src/features/authors/useAuthorArchive.ts` (05, 09); `src/core/index.ts` (05, 06); `src/Routes.tsx`/`docs/agent-guides/project-reference.md` (05 docs, 06 route); `scripts/seo/urls.mjs`, `server.mjs`, `backend.mjs`, `metadata.mjs`, `render.mjs`, `feeds.mjs` and their tests (05, 09 backend/server author source, 06 tag kind); `src/design-system/patterns/posts/fixtures.ts` (05, 06). 05 lands `getAuthorById` so 09 only swaps its post source.

## Verification
`yarn test src/core/utils/public-author-code.test.ts src/core/utils/public-post-code.test.ts src/core/utils/author-slug.utils.test.ts src/features/authors src/features/blog` ; `yarn test scripts/seo` ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn build`. No design-system pattern changes, so `yarn coverage:design-system` is not needed. Manual (owner runs dev server): open both same-name authors, a wrong-name URL, `/authors/connor-tran`, `/authors/1`.

## ADR
- Decision: generic `createPublicIdCodec` factory shared by the post and author codecs, with a separate author prefix and constants.
- Drivers: one audited algorithm; a post code can never parse as an author code; gateway and app share the file.
- Alternatives: copy `public-post-code.mjs` (two copies drift); a single codec with a type byte in the payload (changes post URLs, which are already published).
- Why chosen: no change to existing post URLs, and the smallest surface that keeps a single implementation.
- Consequences: the author constants are permanent; the slug function moves into the shared module.

## Open Questions
- The owner's numeric user id for `config.authorUserId` (publisher `@id`, `metadata.mjs:43,99,153`). The code cannot supply it, and resolving it at runtime by name would bring back first-match.
- AC5 lists cards, comments and profile, but only the post header renders an author link today (`BlogDetailPage.tsx:92`; no `profileHref` in `postSummary.presentation.ts:138`, `comment.presentation.ts:24-25`; no `/authors` under `src/features/profile`). Plan: canonical builder plus the guard test, adding no new links. Confirm whether new author links on cards and comments are wanted.


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- Publisher link in the gateway: the owner's numeric user id is 1.
- AC5 applies to the surfaces that render an author link today (the post header). No new author links are added by this ticket.
- Unify app and gateway slugs for accented names, with matching for old links, as planned.
- Author-code constants and pinned vectors as planned; they are permanent.

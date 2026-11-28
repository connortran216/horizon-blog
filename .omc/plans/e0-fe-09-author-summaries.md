# Plan: E0-FE-09 — Author page loads summaries, not full posts

Spec: `.omc/specs/deep-interview-e0-fe-09-author-summaries.md`. Implemented second in B0-FE-3 (05 -> 09 -> 06), on top of E0-FE-05.

## Requirements Summary
- The public author page lists posts from `GET /posts/summaries?user_id=` (live on production); it stops calling `GET /users/:id/posts` (full bodies, about 1 MB for 59 posts).
- Excerpts come from the API; the client-side markdown excerpt (`authorArchive.presentation.ts:23-27`) is removed.
- Paginated with the `/blog` pattern; the published count is the response `total`. Masthead, bio and layout (spec 028) unchanged.
- The SEO gateway author page reads full posts today (`backend.mjs:382-385` -> `listAllPublishedPosts` -> `/posts`), so it moves to the same source.

## Acceptance Criteria
1. AC1 — The author page requests summaries with the author filter and no longer requests full post records.
2. AC2 — Excerpts shown equal the API excerpt; no table-of-contents text appears.
3. AC3 — Pagination works and the published count matches the API total.
4. AC4 — Loading, empty and error states behave as before.
5. AC5 — The page renders identically for an author with few posts (visual parity with spec 028).
6. AC6 — `yarn test`, `yarn test scripts/seo` if the gateway changed, `yarn lint`, `yarn format`, `yarn build` pass.

## Implementation Steps
- [ ] 1. Options and repository. `src/core/types/blog.types.ts:157-162` `BlogArchiveOptions`: add `userId?: number | string`. `src/core/repositories/blog.repository.ts:288-339` `getPublishedPostSummaries`: forward `user_id: options.userId` and `tags: options.tags?.join(',')` when present (omit when undefined; the cache key `:291` already includes the options). Adding `tags` now saves E0-FE-06 from reopening this method; `getPublishedArchivePosts` (`blog.service.ts:135-152`) still routes `q`/`tags` to `/search/posts`, so `/blog` is unchanged. Test `src/core/repositories/blog.repository.summaries.test.ts` (new, `apiService.get` mocked as in `blog.repository.performance.test.ts`): `passes user_id to /posts/summaries`, `passes tags as a comma list`, `sends neither when absent` (AC1).
- [ ] 2. Repository + service author posts. Replace the body of `getPublicAuthorPosts` (`blog.repository.ts:824-878`) with a call to `getPublishedPostSummaries({ userId: authorId, page, limit })`, returning `RepositoryResult<BlogPostSummariesPage>`; delete `normalizePublicAuthorPosts` (`:170-179`) and the `/users/${authorId}/posts` call. Update signatures in `src/core/types/blog-repository.types.ts:78`, `src/core/types/blog-service.types.ts:84`, `src/core/services/blog.service.ts:247-262` to `Promise<BlogPostSummariesPage>`. Remove `PublicAuthorPostsPage` and `PublicAuthorArchive` (`blog.types.ts:131-136`, `:164-170`) if nothing else imports them (grep showed only `authors.types.ts`). Test in `src/core/services/blog.service.author.test.ts`: `getPublicAuthorPosts asks for summaries filtered by user_id`, `never calls /users/:id/posts` (AC1).
- [ ] 3. Feature types. `src/features/authors/authors.types.ts`: `AuthorPostsPage = BlogPostSummariesPage`; `AuthorArchiveData = { user: PublicAuthor; posts: BlogPostSummary[]; page; limit; total }` declared locally. `useAuthorArchive.ts:181-233`: no logic change beyond types; `total` stays `postsPage.total` (AC3).
- [ ] 4. Presentation. `src/features/authors/authorArchive.presentation.ts`: delete `authorPostExcerpt` and the `EXCERPT_LENGTH`/`buildExcerptFromMarkdown` import (`:10-27`); `toAuthorPostSummary(post: BlogPostSummary)` maps `excerpt` with the shared `postExcerptFrom` (`src/features/blog/postSummary.presentation.ts:110-116`, the same rule `/blog` cards use), `tags: post.tags ?? []`, `publishedAt: post.publishedAt ?? null`, `updatedAt: post.updatedAt`, `author: null`, `cover: null`. `AuthorArchiveStoryListItem.tsx:12-20` keeps rendering `PostRow` with `showCover={false}` (AC2, AC5). Tests in `authorArchive.presentation.test.ts`: replace `derives the excerpt from the markdown body` / `clamps a long Vietnamese body...` (`:26-48`) with `shows the API excerpt as the excerpt`, `shows no table-of-contents text when the API excerpt has none` (fixture excerpt from the spec's leak case), `invents nothing for an empty excerpt`; keep `maps the record onto a row that names no author` and `falls back to the update date...` with summary fixtures (AC2).
- [ ] 5. States and parity. `src/features/authors/pages/AuthorArchivePage.test.tsx` (new; `// @vitest-environment jsdom` + `createRoot`/`act` as `BlogDetailPage.isolation.test.tsx:1-22`, service mocked): `shows the skeleton while summaries load`, `shows the empty state for an author with no blogs`, `shows the list error with retry when summaries fail`, `shows not found when summaries answer 404`, `renders a two-post author with the same rows, count and no pagination change` (asserts headings, facts label "2 published blogs" via `authorArchiveFacts` `:83-91`, row count, `Pagination` props `:168-175`), `moves to page 2 and requests page=2` (AC3, AC4, AC5). Extend `useAuthorArchive.test.tsx` (from 05) with `requests summaries for the resolved id and page`.
- [ ] 6. Gateway. `scripts/seo/backend.mjs`: in `getAuthorById` (added by 05, replacing `getAuthorBySlug` `:382-410`) load posts with a new `listAuthorPostSummaries(id, { page, limit })` -> `/posts/summaries?user_id=&page=&limit=&status=published`, normalized by `normalizePostSummary` (`:72-110`, already provides `description` from the API excerpt) and paged by the response `total` (404 when `page > pageCount`, as `:398-400`). The legacy slug scan used for redirects keeps `listAllPublishedPosts`; the sitemap (`server.mjs:636-639`) keeps it too, out of scope. `server.mjs:338-344`: `withDescriptions` becomes a no-op for these posts (description present). Tests in `backend.test.mjs`: `loads author posts from summaries filtered by user_id`, `does not fetch /posts for a coded author page`, `404s an author page past the last page`; `server.test.mjs` > `author page shows the API excerpt` (AC1, AC2, AC3).
- [ ] 7. Docs. `design-system/pages/author-archive.md`: data source line (summaries, API excerpt), no visual change.

## Files Touched
src/core/types/blog.types.ts; src/core/types/blog-repository.types.ts; src/core/types/blog-service.types.ts; src/core/repositories/blog.repository.ts; src/core/repositories/blog.repository.summaries.test.ts (new); src/core/services/blog.service.ts; src/core/services/blog.service.author.test.ts; src/features/authors/authors.types.ts; src/features/authors/useAuthorArchive.ts; src/features/authors/useAuthorArchive.test.tsx; src/features/authors/authorArchive.presentation.ts; src/features/authors/authorArchive.presentation.test.ts; src/features/authors/components/AuthorArchiveStoryListItem.tsx; src/features/authors/pages/AuthorArchivePage.test.tsx (new); scripts/seo/backend.mjs; scripts/seo/backend.test.mjs; scripts/seo/server.mjs; scripts/seo/server.test.mjs; design-system/pages/author-archive.md

## Patterns to Follow
- Summaries request + page normalization: `blog.repository.ts:288-339`, `:190-199`; mapper `src/core/utils/blog-mapping.utils.ts:78-104`.
- Excerpt rule shared with `/blog`: `src/features/blog/postSummary.presentation.ts:110-116`.
- Pagination already identical to `/blog`: `AuthorArchivePage.tsx:168-175` vs `BlogPage.tsx:231-238`; URL `?page` handling `useAuthorArchive.ts:205-219`.
- Gateway summaries fetch: `scripts/seo/backend.mjs:306-329` (`listPublishedPostSummaries`).
- Status-aware errors: `useAuthorArchive.ts:34-74`.

## Risks
- Contract gap: `api-docs.json` lists only `page`, `limit`, `status` on `/posts/summaries`; the spec says `user_id` (and `tags`) are live. If the API ignores an unknown `user_id`, the page would silently list everyone's posts. Mitigation: tests assert the param; the owner checks one author page against production before merge; E0-BE-04 updates the API docs.
- Date semantics: full records gave `published_at`/`updated_at`; summaries give `publishedAt`/`updatedAt` through `mapApiPostSummaryToBlogSummary`. Same fields, renamed; covered by the "falls back to the update date" test.
- `postExcerptFrom` runs `extractPreviewText` over the API excerpt. For plain-text API excerpts the output equals the input; the test pins equality with a realistic excerpt (AC2). If the API ever sends markdown, stripping is the desired behaviour on `/blog` too.
- Files shared across the bundle (order 05 -> 09 -> 06): `useAuthorArchive.ts` and its test (05 routing, 09 types only); `blog.repository.ts` / `blog.types.ts` / service types (09 adds `userId` and `tags`, 06 only consumes them); `scripts/seo/backend.mjs`, `server.mjs` and tests (05 adds `getAuthorById`, 09 swaps its post source, 06 adds tag functions). Starting 09 before 05 would mean editing `getAuthorBySlug`, which 05 deletes.

## Verification
`yarn test src/core/repositories src/core/services/blog.service.author.test.ts src/features/authors` ; `yarn test scripts/seo` ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn build`. No design-system pattern changed, so no `yarn coverage:design-system` run. Owner (dev server): network tab on an author page shows `/posts/summaries?user_id=` and no `/users/:id/posts`; compare against a screenshot of a few-post author from before the change (AC5).

## ADR
- Decision: keep `getPublicAuthorPosts` as the author use case, now backed by `getPublishedPostSummaries({ userId })`, rather than adding a parallel method.
- Drivers: one summaries code path (cache, normalization, errors); minimal churn for the hook; the `tags` filter for 06 comes for free.
- Alternatives: a new `getAuthorPostSummaries` method next to the old one (leaves a dead full-record path); calling `getPublishedArchivePosts` (routes filters to `/search/posts`, full records).
- Why chosen: removes the only `/users/:id/posts` caller and keeps the service boundary named for the use case.
- Consequences: `PublicAuthorPostsPage` and `normalizePublicAuthorPosts` are deleted.

## Open Questions
- None that block. The spec's bundle id says B0-FE-6 while this bundle is B0-FE-3; the work order 05 -> 09 -> 06 is assumed.


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- This ticket is in bundle B0-FE-3a with E0-FE-05.
- `user_id` and `tags` are live on `/posts/summaries`; `api-docs.json` is stale and is refreshed from the backend's regenerated Swagger after E0-BE-04.

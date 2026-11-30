# Plan: E3-FE-02 — Choose a cover image on the publish page

Spec: `.omc/specs/deep-interview-e3-fe-02-cover-image.md`. Bundle B3-FE-2 `publish-page` (wave 1) with E3-FE-03; this ticket first, then E3-FE-03 on the same page. Contract: E3-BE-02 API Contract. Line numbers are on `epic-horizon-e3` @ `06e9109`; B3-FE-1 merges first and adds `cover_media_id` to `PublicPostRecord`.

## Requirements Summary
- Cover API client (`PUT /posts/{id}/cover`).
- Candidate list from the Markdown's media tokens plus a stale current cover.
- `CoverPicker` field in the publish panel; save on choice; restore on failure.
- `coverReferenceFor` used by the publish preview and full-record mapping.
- Gateway social image follows the cover.

## Acceptance Criteria
1. AC1 — Candidates.
2. AC2 — Save on choice, pending, restore.
3. AC3 — Preview and owner cards; reading page unchanged.
4. AC4 — Gateway social image.
5. AC5 — States and accessibility (owner by eye).
6. AC6 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. Cover reference and API (AC2, AC3). `src/core/utils/blog-mapping.utils.ts`: new exported `coverReferenceFor(record: { cover_media_id?: number | null; content_markdown: string })` (positive safe integer -> `media://{id}`, else `extractFirstImageFromMarkdown`); `mapApiPostToSummary` (`:63-90`) uses it for `featuredImage` (`:83`); its callers (`src/core/repositories/blog.repository.ts:254-257`, `src/core/services/blog.service.ts:115-119,155`) follow without change. If B3-FE-1 has not merged when this starts, add `cover_media_id?: number | null` to `PublicPostRecord` (`src/core/types/blog.types.ts:100-121`) here and drop the duplicate on rebase. `src/features/editor/cover.api.ts` (new): `setPostCover(postId, mediaId: number | null) -> { postId; coverMediaId: number | null; coverImage: string }` via `apiService.put('/posts/${postId}/cover', { media_id })` (the key is always sent, `null` included). Tests `src/core/utils/blog-mapping.cover.test.ts` (new): `uses media://{cover_media_id} when set`, `falls back to the first image when null`, `ignores a zero, negative or fractional cover id`; `cover.api.test.ts`: `sends media_id null to reset`, `maps the response`, `surfaces 404 Media not found as an ApiError`.
- [ ] 2. Candidates and picker state (AC1, AC2). `src/features/editor/coverPicker.logic.ts` (new, pure): `coverCandidates(markdown, currentCoverId)` -> `[{ mediaId; index; caption?; stale }]` (order of first appearance via `parseMediaIdsFromMarkdown`, `src/features/media/media.tokens.ts:15`; caption from the image title when present; a current cover not in the list goes first with `stale: true`); `hasExternalImages(markdown)`; `coverErrorText(error)` mapping 400/403/404 Media/404 Post/429 (with `retryAfterMs`)/status 0 to the States copy. `src/features/editor/useCoverPicker.ts` (new): resolves thumbnails with `resolveMediaSources` (`src/features/media/media.api.ts:233`), `choose(mediaId | null)` with one request at a time, restore on failure, `onPostMissing` callback for 404 Post. Tests `coverPicker.logic.test.ts`: `lists media tokens in order without duplicates`, `puts a stale current cover first`, `skips external image urls and reports them`, `maps each error to its sentence`; `useCoverPicker.test.tsx` (jsdom, api mocked): `saves the choice and updates the cover id`, `restores the previous choice when the save fails`, `reloads candidates on 404 Media not found`, `calls onPostMissing on 404 Post not found`, `ignores a second choice while one is pending`, `aborts the pending save on unmount`.
- [ ] 3. Picker component and page wiring (AC2, AC3, AC5). `src/features/editor/components/CoverPicker.tsx` (new): `Field` "Cover image" + `Radio` group, thumbnails (`ResponsiveImage`, `alt=""`, 16:9, `MediaPlaceholder` on failure), stale marker as text, mounted polite status region, `StateHandoff` on the selected option under the motion policy. `src/features/editor/pages/PublishBlogPage.tsx:245-275`: render `<CoverPicker postId markdown={blog.content_markdown} coverMediaId={blog.cover_media_id ?? null} onSaved={(id) => setBlog({ ...blog, cover_media_id: id })} onPostMissing={...same navigate as :95} />` before the series field; the preview (`:147`) picks up the change through `mapApiPostToSummary`. `src/features/blog/components/BlogReaderFrame.tsx:122-125`: rewrite the comment (the reading page keeps lifting its first image; the chosen cover is for cards). Tests `CoverPicker.test.tsx` (static markup): `renders First image (default) and one labelled option per candidate`, `marks a stale cover with text`, `shows the hint when there is nothing to choose`, `mounts the status region empty`; `PublishBlogPage.cover.test.tsx` (new, jsdom, services mocked): `shows the chosen cover in the landing preview after saving`, `keeps the series field and publish flow unchanged`.
- [ ] 4. Gateway social image (AC4). `scripts/seo/backend.mjs:78-114` `normalizePost`: `coverMediaId` (positive safe integer or undefined); `hasImage` from `coverMediaId ? true : canResolveImage(extractFirstImageUrl(...))` (`:96`); `resolvePostImageSource` (`:927-965`): `rawImage = post.coverMediaId ? 'media://' + post.coverMediaId : extractFirstImageUrl(post.contentMarkdown)`; the https + allowed-host check (`:956-965`) unchanged. Tests `backend.test.mjs`: `serves the chosen cover as the post image`, `falls back to the first image without a cover`, `ignores a non-integer cover_media_id`, `still refuses a cover that resolves to a host outside the allow-list`. Do not run Prettier over `scripts/seo`.
- [ ] 5. Ledger and docs (AC6). Rows for `CoverPicker.tsx` (editor-publishing-pattern) and `useCoverPicker.ts` (behavior-infrastructure if the ledger counts hooks there, else none), owner `E3-FE-02`; updated rows for `PublishBlogPage.tsx`, `BlogReaderFrame.tsx`; regenerate `design-system/coverage-report.md`; `design-system/pages/editor.md` (publish page: cover field); `docs/agent-guides/domain.md` (cover rule: cards and social image follow `cover_media_id`; reader lifts the first image).

## Files Touched
src/core/types/blog.types.ts (only if B3-FE-1 has not merged); src/core/utils/blog-mapping.utils.ts; src/core/utils/blog-mapping.cover.test.ts (new); src/features/editor/cover.api.ts (new); src/features/editor/cover.api.test.ts (new); src/features/editor/coverPicker.logic.ts (new); src/features/editor/coverPicker.logic.test.ts (new); src/features/editor/useCoverPicker.ts (new); src/features/editor/useCoverPicker.test.tsx (new); src/features/editor/components/CoverPicker.tsx (new); src/features/editor/components/CoverPicker.test.tsx (new); src/features/editor/pages/PublishBlogPage.tsx; src/features/editor/pages/PublishBlogPage.cover.test.tsx (new); src/features/blog/components/BlogReaderFrame.tsx; scripts/seo/backend.mjs; scripts/seo/backend.test.mjs; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/editor.md; docs/agent-guides/domain.md

## Patterns to Follow
- Media token parsing and resolution: `src/features/media/media.tokens.ts:15-56`, `src/features/media/media.api.ts:233-256`; cover resolution for cards `src/features/media/useResolvedCoverImage.ts:17`; preview card `src/features/editor/components/PublishBlogPreviewCard.tsx:40-55`.
- Fields beside the publish panel and status outside `Field`'s error channel: `src/features/editor/pages/PublishBlogPage.tsx:245-274`.
- Gateway media resolution: `scripts/seo/backend.mjs:927-965`.

## Risks
- **Two meanings of "cover":** cards show the chosen image while the reading page opens with the first one. The hint says so; the owner confirms (Open Question).
- **Saving outside Publish:** the cover is saved on the draft immediately; leaving without publishing keeps it. Intended (own resource).
- **Stale tokens:** an image removed in the editor is deleted from post media by the editor (`src/components/editor/CrepeEditor.tsx:535-564`), which resets the cover through `ON DELETE SET NULL`; a stale cover can only appear when the delete failed.
- Shared files with other E3 FE tickets and merge order (B3-FE-1, then B3-FE-2, then B3-FE-3, then B3-FE-4):
  - `PublishBlogPage.tsx` — E3-FE-03 (same bundle, after this ticket) and E3-FE-05 (B3-FE-3 replaces the post-publish `navigate`, `:180`). B3-FE-2 merges before B3-FE-3.
  - `scripts/seo/backend.mjs`, `backend.test.mjs` — E3-FE-01 (`originalUrl` in `normalizePost`). B3-FE-1 merges first.
  - `blog.types.ts` — E3-FE-01. `BlogReaderFrame.tsx` — E3-FE-01 (source line).
- Shared with E2 FE work: `BlogReaderFrame.tsx` (E2-FE-02/03); `blog-mapping.utils.ts` is not in an E2 plan. Rebase on `epic-horizon-e2` after the E2 FE bundles merge.

## Verification
`yarn test src/features/editor src/core/utils src/features/blog` ; `yarn test scripts/seo` ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E3-BE-02: a draft with three uploaded images and one external image (note shown; three options); choose image 2 (preview switches, status announced), reset to default, publish; the post's card on `/blog` and the author page shows image 2; the reading page still opens with image 1; after `yarn build` + `yarn preview:meta`, `/seo/post-image/{id}` serves image 2; delete image 2 in the editor and return (default again); 320/768/1440 px, light and dark, reduced motion, keyboard only.

## ADR
- Decision: a radio group of the post's own images on the publish page, saved immediately through the cover endpoint; cards, the publish preview and the social image follow it; the reading page keeps its lifted first image.
- Drivers: the backend accepts only this post's media; the reading page's cover lifting is a tested layout rule; fewest moving parts.
- Alternatives: saving the cover with Publish (lost on Schedule, two writes to reason about); moving the reading page's cover too (changes `extractArticleCoverImage` and every reader layout test, and the body would then show the cover image twice or lose it).
- Why chosen: independent idempotent resource, no change to the reading layout.
- Consequences: a writer who wants the reading page to open with another image still reorders the body.
- Follow-ups: reader cover follows `cover_media_id` if the owner asks.

## Open Questions
- Keep the reading page opening with the first image while cards and the social image use the chosen cover. Recommendation: yes for E3.
- Only images uploaded to this post can be chosen; linked images are excluded with a note. Recommendation: yes (backend rule).
- The gateway social image follows the chosen cover. Recommendation: yes.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator under the owner's standing instruction to take the recommended option on every open question; these override anything above that conflicts.
- Schema S3 exactly as recorded in IMPLEMENTATION_PLAN.md section 6 (migration 000028, owned by B3-BE-2); no other schema change in E3.
- Every open question in this plan takes the recommendation written in it.
- E3 code starts only after the E2 bundles have merged into epic-horizon-e2; each E3 bundle branch is cut from the then-current epic-horizon-e3 after merging epic-horizon-e2 into it, so migrations stay in order (000025-000027 before 000028).
- Anything that can only be confirmed on production (the public MCP address, the Codex snippet, YouTube player behaviour) is listed for the owner and never guessed into code; the MCP address comes from existing configuration.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

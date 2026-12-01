# Plan: E3-FE-05 — Author comment removal; after-publish screen

Spec: `.omc/specs/deep-interview-e3-fe-05-comment-removal-after-publish.md`. Bundle B3-FE-3 `author-pages` (wave 1), after E3-FE-04 in the same bundle. Contract: E3-BE-05 (no API change). Line numbers are on `epic-horizon-e3` @ `06e9109`; B3-FE-2 merges before this bundle and also edits `PublishBlogPage.tsx`.

## Requirements Summary
- `removalKind` and moderation copy in the remove confirmation.
- Remove-specific error handling (409, 404, 403, 429, other) and the tombstone count fix.
- Owner hint under the Discussion heading.
- `/blog-editor/published?id=` screen: link, Share, shared-card preview, next actions; publish navigates there.

## Acceptance Criteria
1. AC1 — Moderation vs own copy.
2. AC2 — Removed state and count.
3. AC3 — Error handling.
4. AC4 — Owner hint.
5. AC5 — After-publish screen and redirect rules.
6. AC6 — Accessibility and widths (owner by eye).
7. AC7 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. Removal logic (AC1, AC3). `src/features/comments/commentRemoval.logic.ts` (new, pure): `removalKind(comment)` (`canRemove && !canEdit` -> `'moderation'`, else `'own'`); `removalCopy(kind, authorName?)` -> `{ header; body; confirmLabel; buttonName }`; `removalErrorState(error)` -> `{ kind: 'already-removed' | 'gone' | 'forbidden' | 'rate-limited' | 'failed'; message; retryAt? }` from `ApiError.status` and `retryAfterMs` (`src/core/services/api.service.ts:11-27`). Tests `commentRemoval.logic.test.ts`: `treats a removable comment the viewer cannot edit as moderation`, `treats the viewer's own comment as own`, `names the reader in the moderation copy and falls back without a name`, `keeps the existing copy for an own comment`, `maps 409 to already removed`, `maps 404 to gone`, `maps 403 to forbidden`, `uses Retry-After for 429`, `maps 500 and status 0 to failed`.
- [ ] 2. Hook and section (AC2-AC4). `src/features/comments/useBlogComments.ts:225-278`: `removeComment` stores `mutationError` as `{ action: 'remove'; ... removalErrorState(error) }` (other actions keep a string message, now `{ action: 'save'; message }`); on `already-removed` apply the same reducer path as a success with `retainTombstone: true` (`applyCommentRemoval`, `src/features/comments/comments.reducer.ts`) and resolve instead of throwing; on `gone` reload the first page and resolve; otherwise throw as today (the dialog stays open, `src/features/comments/components/CommentActions.tsx:43-50`); decrement `commentCount` (`:268-270`) only when `!result.retainTombstone`. `src/features/comments/components/CommentSection.tsx:85-114`: owner hint line when `discussion?.canManageComments`; the feedback surface headline comes from the error (`remove` errors use their message, the save path keeps "That comment could not be saved"); a mounted polite region announces "Comments updated." after a `gone` reload. `src/features/comments/components/CommentActions.tsx:38-104`: header/body/confirm label from `removalCopy(removalKind(comment), comment.author?.name)`; the row button's accessible name is `buttonName` ("Remove {Name}'s comment" for moderation, "Remove" otherwise). Tests `comments.reducer.test.ts` > `keeps the count when the removed comment stays as a tombstone` (if the count lives in the hook, `useBlogComments.remove.test.tsx` (new, jsdom, service mocked) instead) plus `useBlogComments.remove.test.tsx`: `decrements the count only without a tombstone`, `marks the comment removed on 409 without an error`, `reloads the first page on 404`, `keeps the error and rethrows on 403`; `CommentActions.test.tsx` > `shows the moderation copy for a reader's comment`, `keeps the existing copy for an own comment`, `names the Remove button with the reader`; `CommentSection.states.test.tsx` > `shows the owner hint only when the viewer manages comments`, `renders the removal error message instead of the save headline`, `renders a removed comment with the existing removed state after an author removal`.
- [ ] 3. After-publish screen (AC5, AC6). `src/features/editor/published/publishedScreen.logic.ts` (new, pure): `publishedLinks(post, origin, can)` -> `{ publicUrl; publicPath; analyticsPath? }` (public path via `toPublicPostPath`, `src/core/utils/public-post-code.mjs:35`; analytics only when `can(authorization, 'analytics:read:own')`); `sharedCardFields(post)` -> `{ title; excerpt (180, via generateMarkdownExcerpt, src/core/utils/blog-mapping.utils.ts:46); coverRef (mapApiPostToSummary(post).featuredImage); host }`; `publishedRedirect(post)` -> `null | 'publish'` when status is not `published`. `src/features/editor/published/usePublishedPost.ts` (new): reads `id` from the query, loads with `loadEditablePost` (`src/features/editor/editor-post.service.ts:27-29`), aborts navigation on unmount. `components/SharedCardPreview.tsx` (new): `Surface` with `ResponsiveImage` (cover via `useResolvedCoverMedia`, `src/features/media/useResolvedCoverImage.ts:17`; `MediaPlaceholder` without one), host, title, excerpt, note. `pages/PublishedPage.tsx` (new) + `src/pages/Published.tsx` (thin wrapper): heading focus on arrival, link text, `ShareAction url title` (`src/design-system/patterns/reader/ShareAction.tsx:41-50`), preview, actions, one `Reveal`. `src/Routes.tsx:77-84`: `/blog-editor/published` with `ProtectedRoute requiredPermission="content:manage:own"`. `src/features/editor/pages/PublishBlogPage.tsx:180`: `navigate('/blog-editor/published?id=' + published.id)`. Tests `publishedScreen.logic.test.ts`: `builds the absolute public link`, `adds the analytics path only with analytics:read:own`, `cuts the excerpt at 180 characters`, `uses the chosen cover reference`, `redirects a draft to the publish page`; `PublishedPage.test.tsx` (static markup + jsdom for redirects): `renders the live heading, link, share and actions`, `hides See how it does without analytics permission`, `redirects an unpublished post to the publish page`, `falls back to the profile when loading fails`; `src/Routes.test.tsx` > `guards /blog-editor/published behind content:manage:own`; `PublishBlogPage.cover.test.tsx` (from E3-FE-02) or a new `PublishBlogPage.published.test.tsx` > `lands on the published screen after Publish now`, `still goes to the profile after scheduling`.
- [ ] 4. Gateway test (AC5). No gateway code change: `/blog-editor/*` is private (`scripts/seo/urls.mjs:186-194`). `scripts/seo/urls.test.mjs` > `treats /blog-editor/published as private and noindex-nofollow`. Do not run Prettier over `scripts/seo`.
- [ ] 5. Ledger and docs (AC7). Rows for `PublishedPage.tsx` (page-composition), `SharedCardPreview.tsx` (editor-publishing-pattern), owner `E3-FE-05`; updated rows for `CommentActions.tsx`, `CommentSection.tsx`, `PublishBlogPage.tsx`; regenerate `design-system/coverage-report.md`; `design-system/pages/editor.md` (after-publish screen), `design-system/pages/reader.md` (moderation copy, owner hint); `docs/agent-guides/project-reference.md` (route `/blog-editor/published`); `docs/agent-guides/domain.md` (author removal rule, tombstone count, publish lands on the published screen).

## Files Touched
src/features/comments/commentRemoval.logic.ts (new); src/features/comments/commentRemoval.logic.test.ts (new); src/features/comments/useBlogComments.ts; src/features/comments/useBlogComments.remove.test.tsx (new); src/features/comments/comments.reducer.ts (only if the count moves there); src/features/comments/comments.reducer.test.ts; src/features/comments/components/CommentActions.tsx; src/features/comments/components/CommentActions.test.tsx; src/features/comments/components/CommentSection.tsx; src/features/comments/components/CommentSection.states.test.tsx; src/features/editor/published/publishedScreen.logic.ts (new); src/features/editor/published/publishedScreen.logic.test.ts (new); src/features/editor/published/usePublishedPost.ts (new); src/features/editor/published/components/SharedCardPreview.tsx (new); src/features/editor/published/pages/PublishedPage.tsx (new); src/features/editor/published/pages/PublishedPage.test.tsx (new); src/pages/Published.tsx (new); src/Routes.tsx; src/Routes.test.tsx; src/features/editor/pages/PublishBlogPage.tsx; src/features/editor/pages/PublishBlogPage.published.test.tsx (new); scripts/seo/urls.test.mjs; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/editor.md; design-system/pages/reader.md; docs/agent-guides/project-reference.md; docs/agent-guides/domain.md

## Patterns to Follow
- Removal and its reducer: `src/features/comments/useBlogComments.ts:225-278`, `src/features/comments/comments.reducer.ts`, `src/features/comments/comments.service.ts:87-96`.
- Confirmation dialog: `src/features/comments/components/CommentActions.tsx:72-104`.
- Owner-gated section controls: `src/features/comments/components/CommentSection.tsx:94-106`.
- Share and copy with announced failure: `src/design-system/patterns/reader/ShareAction.tsx:1-13,41-50`.
- Owner post load and fallback: `src/features/editor/pages/PublishBlogPage.tsx:90-96`.

## Risks
- **Moderation inferred from `can_edit`:** correct for the current backend (`can_edit` is author-only, backend `services/comment_service.go:473`); if `can_edit` ever covers moderators, the copy would say "own" for others' comments. A test names the rule; an `is_mine` field would make it explicit (not needed for E3).
- **409 swallowed:** treating 409 as success could hide a real conflict; the backend's only 409 for removal is "already removed" (E3-BE-05 D5).
- **Publish now leaves the publish page for a new route:** any bookmark or test that expected the public post right after publishing changes; the screen links to it as its first action.
- Shared files with other E3 FE tickets and merge order (B3-FE-1, B3-FE-2, then B3-FE-3, then B3-FE-4):
  - `PublishBlogPage.tsx` — E3-FE-02 and E3-FE-03 (B3-FE-2) edit the same file; B3-FE-2 merges before B3-FE-3 and this ticket rebases on it (only `:180` changes here).
  - `Routes.tsx`, `Routes.test.tsx`, `urls.test.mjs` — E3-FE-01 and E3-FE-04.
  - `blog-mapping.utils.ts` (read only here) — E3-FE-02 changes `featuredImage`.
- Shared with E2 FE work: `CommentSection.tsx`/`useBlogComments.ts` are not in an E2 FE plan, but E2-BE-04 changes comment creation on the backend (no FE contract change); `Routes.tsx` and `urls.test.mjs` (E2-FE-05, E2-FE-06). Rebase on `epic-horizon-e2` after the E2 FE bundles merge.
- **Tombstone count after 409:** a 409 marks the comment removed locally and leaves the count alone, so it may read one high until the next reload.

## Verification
`yarn test src/features/comments src/features/editor src/Routes.test.tsx` ; `yarn test scripts/seo` ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E3-BE-05: as a reader comment on another account's post and reply to yourself; as the post's author remove the reader's top comment with a reply (tombstone, count unchanged) and a leaf comment (gone, count -1); remove one from two tabs (second tab: already removed message); remove your own comment (existing copy); publish a draft (lands on "Your blog is live"; copy the link; open Share; view the blog); open the published URL for a draft id (goes to the publish page); after `yarn build` + `yarn preview:meta`, `/blog-editor/published` carries `noindex, nofollow`; 320/768/1440 px, light and dark, reduced motion, keyboard only, VoiceOver.

## ADR
- Decision: keep the API-driven Remove control and add author-specific copy, precise remove errors and a correct count; add a small dedicated after-publish route.
- Drivers: the capability already exists end to end; the comment response has no author id; the roadmap asks for link, share and a card preview after publishing.
- Alternatives: an `is_mine` field (backend change, not allowed); a toast plus redirect to the post (no room for share and preview); rendering the after-publish state inside the publish page (a reload would show the publish form for a live post).
- Why chosen: smallest change that makes author moderation clear; a reloadable, private success screen.
- Consequences: Publish now lands on an intermediate screen.
- Follow-ups: notify the commenter (E3-BE-05 OQ2); hide notifications of removed comments (E3-BE-05 OQ3).

## Open Questions
- After-publish screen as its own route `/blog-editor/published?id=`. Recommendation: yes (reloadable, private by prefix).
- "See how it does" links to the post's analytics only for accounts with `analytics:read:own`. Recommendation: yes.
- The shared-card preview is built from the gateway's fields rather than fetching the gateway image. Recommendation: yes; it works in development and needs no extra request.
- Treat 409 on removal as already removed (no error). Recommendation: yes.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator under the owner's standing instruction to take the recommended option on every open question; these override anything above that conflicts.
- Schema S3 exactly as recorded in IMPLEMENTATION_PLAN.md section 6 (migration 000028, owned by B3-BE-2); no other schema change in E3.
- Every open question in this plan takes the recommendation written in it.
- E3 code starts only after the E2 bundles have merged into epic-horizon-e2; each E3 bundle branch is cut from the then-current epic-horizon-e3 after merging epic-horizon-e2 into it, so migrations stay in order (000025-000027 before 000028).
- Anything that can only be confirmed on production (the public MCP address, the Codex snippet, YouTube player behaviour) is listed for the owner and never guessed into code; the MCP address comes from existing configuration.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

# Plan: E2-FE-03 — Author block at the end of a post

Spec: `.omc/specs/deep-interview-e2-fe-03-author-block.md`. Bundle B2-FE-2 `follow-ui` (wave 1), after E2-FE-02 in the same bundle. Contract: E2-BE-02 (`follower_count`), E0-BE-04 (author summaries). Line numbers are on `epic-horizon-e2` @ `4801343`.

## Requirements Summary
- New `authorBlock` reader region and slot between `feedback` and `discussion`.
- `PostAuthorBlock`: identity, bio, follower count, `FollowButton`, up to two other posts, write line.
- Loads public profile and the author's first summaries page after the article; degrades on failure.

## Acceptance Criteria
1. AC1 — Region order.
2. AC2 — Content and per-viewer rules.
3. AC3 — Degradation and unmount safety.
4. AC4 — Shared follow state with the header.
5. AC5 — Accessibility and layout (owner by eye).
6. AC6 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. Reader region (AC1). `src/design-system/patterns/reader/reader.logic.ts:358-367`: insert `'authorBlock'` after `'feedback'`; `ReaderElement` `'authorBlock'` -> `'authorBlock'` (the existing `'author'` element stays the byline in `metadata`). `DESIGN.md` reader order sentence gains the author block. `src/design-system/patterns/reader/ReaderFrame.tsx:38-61,115-126,273-276`: optional `authorBlock?: ReactNode` rendered between `{feedback}` and `{discussion}`; doc comment updated. Gallery `src/design-system/gallery/entries/reader.tsx` shows a frame with the slot filled. Tests `reader.test.ts`: `orders the authorBlock region after feedback and before discussion`, `keeps authorBlock after the prose`, `still maps the author byline to metadata`; `src/design-system/patterns/reader/ReaderFrame.slots.test.tsx` (new, static markup): `renders the author block between feedback and discussion`, `renders nothing for an empty author block`.
- [ ] 2. Data hook (AC2, AC3). `src/features/blog/usePostAuthorBlock.ts` (new): input `{ authorId?: number; currentPostId?: number; enabled }`; runs `getBlogService().getPublicAuthorProfile(String(id))` and `getPublicAuthorPosts(String(id), 1, 3)` (`src/core/services/blog.service.ts:260,338-343`) in parallel once the article is loaded; returns `{ profile, profileStatus, otherPosts (current removed, max 2), postsStatus }`; answers after unmount or an id change are dropped. Pure helper `src/features/blog/postAuthorBlock.logic.ts`: `otherPostsFor(posts, currentId, 2)`, `authorBlockVisible({ authorId })`. Tests `postAuthorBlock.logic.test.ts`: `drops the current post and keeps two`, `hides the block for a missing or out-of-range id`; `usePostAuthorBlock.test.tsx` (jsdom, service mocked): `loads profile and posts once the article is ready`, `keeps the owner fallback when the profile fails`, `hides the list when posts fail`, `ignores answers after unmount`.
- [ ] 3. Block component (AC2, AC4, AC5). `src/features/blog/components/PostAuthorBlock.tsx` (new): `Stack as="section" aria-labelledby`, `Eyebrow` "Written by", `AuthorIdentity` linking with `getAuthorArchivePath` (`src/features/blog/blog.utils.ts:68-77`), h2 name, bio `Text`, count via `pluralise` (`src/design-system/patterns/posts/content.logic.ts:256`, store value first), `FollowButton` (E2-FE-02; absent on your own post), "More from {name}" with `PostRow`s linking through `toPublicPostPath`, write line with `writeEntryPath` (`src/app/layouts/navbar.logic.ts:64-66`), `Reveal` on entry under the motion policy; skeletons while loading. Tests `PostAuthorBlock.test.tsx` (static markup): `renders name, bio, count, Follow and two posts`, `omits Follow on your own post but keeps the write line`, `sends writers to the editor and others to /write`, `omits the count when the backend sends none`, `renders the owner fallback without bio`, `labels the section by the author heading`.
- [ ] 4. Wire into the reader (AC1-AC4). `src/features/blog/components/BlogReaderFrame.tsx:109-185,463-466`: optional `authorSection?: ReactNode` passed to `ReaderFrame` as `authorBlock`. `src/features/blog/pages/BlogDetailPage.tsx:160-189`: builds `<PostAuthorBlock .../>` from `usePostAuthorBlock({ authorId: getPostAuthorId(post), currentPostId: post?.id, enabled: Boolean(post) })`. `ProfileBlogDetailPage` passes nothing. Tests `BlogReaderFrame.test.tsx` > `passes the author section into the frame after reactions`; `BlogDetailPage.follow.test.tsx` (from E2-FE-02) > `renders the header button and the end block for the same author`.
- [ ] 5. Ledger and docs (AC6). Rows for `PostAuthorBlock.tsx` (post-pattern, owner `E2-FE-03`); updated `ReaderFrame` gallery coverage; regenerate `coverage-report.md`; `design-system/pages/reader.md` hierarchy gains "author block (after feedback, before conversation)"; `docs/agent-guides/domain.md` notes the block's two requests.

## Files Touched
src/design-system/patterns/reader/reader.logic.ts; src/design-system/patterns/reader/reader.test.ts; src/design-system/patterns/reader/ReaderFrame.tsx; src/design-system/patterns/reader/ReaderFrame.slots.test.tsx (new); src/design-system/gallery/entries/reader.tsx; DESIGN.md; src/features/blog/postAuthorBlock.logic.ts (new); src/features/blog/postAuthorBlock.logic.test.ts (new); src/features/blog/usePostAuthorBlock.ts (new); src/features/blog/usePostAuthorBlock.test.tsx (new); src/features/blog/components/PostAuthorBlock.tsx (new); src/features/blog/components/PostAuthorBlock.test.tsx (new); src/features/blog/components/BlogReaderFrame.tsx; src/features/blog/components/BlogReaderFrame.test.tsx; src/features/blog/pages/BlogDetailPage.tsx; src/features/blog/pages/BlogDetailPage.follow.test.tsx; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/reader.md; docs/agent-guides/domain.md

## Patterns to Follow
- Related posts block after the article: `src/features/blog/components/RelatedPosts.tsx`; request with an `isCurrent` guard: `src/features/blog/pages/BlogDetailPage.tsx:109-132`.
- Silent section failure: `BlogDetailPage.tsx:170-186` (`ErrorBoundary` around the discussion) — the block gets the same boundary.
- Author identity: `src/design-system/patterns/posts/AuthorIdentity.tsx`; profile fetch: `src/features/authors/useAuthorArchive.ts:182-225`.

## Risks
- **Design-system region change:** adding a region touches `ReaderFrame` and its contract test; any other reader using the frame (`/profile/:username/blog/:id`, `/series/:slug`, `design-system/pages/reader.md:12-14`) gets the slot but passes nothing, so nothing changes there.
- **Two extra requests per post view** (public profile is cached by the repository, `blog.repository.ts:898-915`; summaries are not). Acceptable; they start after the article and never block it.
- **Scope beyond the ticket line:** "two more posts" comes from `ROADMAP.md:142`, not the ticket (Open Question).
- Shared files with other E2 FE tickets and merge order:
  - `BlogReaderFrame.tsx`, `BlogDetailPage.tsx`, `BlogDetailPage.follow.test.tsx`, `reader.logic.ts`, `reader.test.ts` — E2-FE-02 first in this bundle.
  - `FollowButton`, `followStore` — consumed from E2-FE-02.
  - Not touched: `Navbar.tsx`, `App.tsx`, `Routes.tsx`, `urls.mjs`.
  - Ledger, coverage report, `reader.md`, `domain.md` — other bundles; B2-FE-2 merges after B2-FE-1.

## Verification
`yarn test src/features/blog src/design-system/patterns/reader` ; `yarn test scripts/seo` (bundle gate; no gateway change) ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner: a post by an author with a bio and 3+ posts, one with no bio and one post, your own post; follow at the end and scroll up (header agrees); guest; stop the backend after the article loads (block degrades, article intact); 320, 768, 1440 px; light and dark; reduced motion; heading order in VoiceOver's rotor (h1, h2 author, h2 comments).

## ADR
- Decision: a dedicated reader region after feedback for the author block, fed by the public profile and the author's summaries, with the shared Follow button.
- Drivers: U6 (no invitation at the end of a post); the reader's fixed region order; one follow state per author.
- Alternatives: render the block inside `related` (mixes two purposes, sits after comments); inside `feedback` (breaks the "feedback = reactions" meaning).
- Why chosen: the order stays structural and tested.
- Consequences: one more `ReaderFrame` slot.
- Follow-ups: author directory link when it exists (Đợt 4).

## Open Questions
- Include "two other posts" from the roadmap (`ROADMAP.md:142`) although the ticket line does not name them? Recommendation: include.
- Show the block on your own post (without Follow)? Recommendation: yes, it shows how readers see you.
- New `author` region in the design system's reader contract. Recommendation: approve.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on every open question; these override anything above that conflicts.
- Schema S2 exactly as approved (migrations 000025, 000026, 000027); no other schema change in E2.
- Every open question in this plan takes the recommendation written in it.
- Signed-in readers: the language-order control moves into the account menu; guests keep it in the header. The bell shows from 681 px; below that the mobile-menu button carries an unread dot and the menu lists Notifications.
- The Follow button is allowed in the post header next to the author (the reader opening-metadata rule is relaxed for this one author action) and also appears in the end-of-post author block.
- Accepted gaps: a reader who followed after the first publish, or anyone after the 90-day purge, can be notified again on republish; feeds order by created_at like E1.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

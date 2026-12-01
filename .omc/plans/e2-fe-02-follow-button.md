# Plan: E2-FE-02 — Follow button on the post header and the author page, follower count

Spec: `.omc/specs/deep-interview-e2-fe-02-follow-button.md`. Bundle B2-FE-2 `follow-ui` (wave 1) with E2-FE-03 and E2-FE-04; this ticket first. Merged after B2-FE-1. Contract: E2-BE-02 API Contract. Line numbers are on `epic-horizon-e2` @ `4801343`.

## Requirements Summary
- Follow API client (`GET`/`POST`/`DELETE /users/{id}/follow`) with abort signal.
- One follow store per page view, keyed by user id; optimistic toggle with rollback; 429 wait from `retryAfterMs` (default 3000 ms).
- `FollowButton` for signed-in viewers, guest link to `/login` with full `from`; hidden for yourself.
- Post header placement via a new `follow` reader element mapped to `metadata`; author page stat + button.
- `PublicAuthor.follower_count`; cache freshness.

## Acceptance Criteria
1. AC1 — Visibility rules and guest link.
2. AC2 — Return after password sign-in with search and hash, no auto-follow (Google and email verification by the owner).
3. AC3 — Optimistic toggle, single request, shared state.
4. AC4 — Failure rollbacks.
5. AC5 — Author page Followers stat and freshness.
6. AC6 — One GET per author per page view; none for guests.
7. AC7 — Accessibility and layout (owner by eye).
8. AC8 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. API and types (AC5, AC6). `src/core/types/blog.types.ts:141-146` `PublicAuthor` + `follower_count?: number`; `src/core/repositories/blog.repository.ts:210-216` `normalizePublicAuthorProfile` keeps it only as a non-negative safe integer; new `invalidatePublicAuthorProfile(authorId)` deleting the `public-author-profile` cache key (`:898-915`), exposed through `src/core/services/blog.service.ts:260` and the types files (`blog-repository.types.ts:79`, `blog-service.types.ts:111`). `src/features/follow/follow.types.ts` (new): `ApiFollowState { user_id; following; follower_count }`, `FollowState`. `src/features/follow/follow.api.ts` (new): `getFollowState(id, { signal })`, `follow(id)`, `unfollow(id)` via `apiService.get/post/delete('/users/${id}/follow')` (authenticated, `src/core/services/api.service.ts:68-90`); the id is checked as a positive 32-bit integer before any request. Tests `src/core/repositories/blog.repository.followers.test.ts` (new): `maps follower_count`, `drops a negative or fractional follower_count`, `invalidates the cached public profile`; `src/features/follow/follow.api.test.ts` (new): `asks /users/{id}/follow with the signal`, `posts and deletes on the same path`, `refuses an id outside the 32-bit range without a request`.
- [ ] 2. Store and rules (AC3, AC4, AC6). `src/features/follow/follow.logic.ts` (new, pure): `FOLLOW_RETRY_AFTER_DEFAULT_MS = 3000`; `optimisticToggle(state)`, `settle(state, response)`, `rollback(previous)`, `followFailure(error) -> 'rate-limited' | 'gone' | 'signed-out' | 'error'` with the wait from `rateLimitWaitMs`-style logic over `ApiError.retryAfterMs`; `canFollow({ viewerId, authorId })`; `guestFollowLocation(location) -> { pathname: '/login', state: { from } }` with `from = pathname + search + hash`. `src/features/follow/followStore.ts` (new): `Map<number, Entry>` + listeners, `useFollowState(authorId, initialCount?)` via `useSyncExternalStore`, one in-flight GET per id (deduped), `toggle(id)` that ignores calls while busy, `reset()` called on sign-out (subscribed to auth `status`). Tests `follow.logic.test.ts`: `flips following and the count by one`, `takes following and the count from the server answer`, `restores the previous state on failure`, `maps 429 to rate-limited with Retry-After or 3000 ms`, `maps 404 to gone and 401 to signed-out`, `never offers following yourself or an unknown author`, `keeps search and hash in the sign-in return path`; `followStore.test.tsx` (jsdom, api mocked): `sends one GET per author for two subscribers`, `sends no GET for a guest`, `ignores a second toggle while one is in flight`, `keeps two buttons for the same author equal`, `rolls back and blocks for the wait on 429`, `clears on sign-out`, `ignores an answer after reset`.
- [ ] 3. Button (AC1, AC2, AC3, AC4, AC7). `src/features/follow/components/FollowButton.tsx` (new): props `{ authorId; authorName; size?: 'sm' | 'md' }`; signed-in: design-system `Button` (`tone="secondary"` not following / `tone="quiet"` following), `aria-pressed`, `aria-busy`, disabled while waiting out a 429; guest: `ActionLink` to `/login` with `state={{ from }}`; a `Box role="status"` mounted beside it for success and error text; renders nothing when `canFollow` is false. `PressFeedback` only when the motion policy allows. Tests `FollowButton.test.tsx` (static markup + jsdom for clicks): `renders Follow with aria-pressed false`, `keeps the name Follow {name} and sets aria-pressed when following`, `renders a sign-in link for a guest with the full return path`, `renders nothing for your own id`, `sends no follow request on mount after a guest returns`, `mounts the status region before any message`, `shows the rate-limit message and disables for the wait`.
- [ ] 4. Post header (AC1, AC7). `src/design-system/patterns/reader/reader.logic.ts:375-410`: add `'follow'` to `ReaderElement` and map it to `'metadata'` explicitly with a comment that it is about the author, not the article. `src/design-system/patterns/reader/reader.test.ts`: `places follow in the opening metadata` and the existing reaction/share guard unchanged. `src/features/blog/components/BlogReaderFrame.tsx:109-185,338-381`: optional `authorAction?: ReactNode` rendered after "View archive" in `Metadata`, wrapping onto its own line at `base`. `src/features/blog/pages/BlogDetailPage.tsx:143-190`: passes `<FollowButton authorId={getPostAuthorId(post)} authorName={getPostAuthorName(post)} size="sm" />` (`src/features/blog/blog.utils.ts:59-66`). Tests `BlogReaderFrame.test.tsx` > `renders the author action after View archive`, `renders no author action when none is given`; `src/features/blog/pages/BlogDetailPage.follow.test.tsx` (new, static markup with auth mocked) > `hides Follow on your own post`, `shows Follow for another author's post`.
- [ ] 5. Author page (AC1, AC5). `src/features/authors/components/AuthorArchiveHero.tsx:27-58`: stats `Published` and, when `follower_count` is defined, `Followers` (value from the store when present, else the profile); `actions` = `FollowButton` then "Browse all blogs"; rewrite the comment at `:9-12`. `useAuthorArchive.ts:138` passes `authorId` through (already returned, `:317-319`). After a toggle the store calls `invalidatePublicAuthorProfile(id)`. Tests `src/features/authors/components/AuthorArchiveHero.test.tsx` (new): `shows Followers from follower_count`, `omits Followers when the backend sends none`, `shows the store count after a follow`, `hides Follow on your own author page`; `AuthorArchivePage.test.tsx` extended: `renders the follower count for a guest`.
- [ ] 6. Ledger and docs (AC8). Rows for `FollowButton.tsx` (account-identity-pattern, owner `E2-FE-02`), `followStore.ts` (behavior-infrastructure); updated rows for `BlogReaderFrame.tsx`, `AuthorArchiveHero.tsx`; gallery note for the reader element change in `src/design-system/gallery/entries/reader.tsx`; regenerate `coverage-report.md`; `design-system/pages/reader.md` (Follow in metadata) and `author-archive.md` (Followers stat, Follow); `docs/agent-guides/domain.md` (follow rules: optimistic, no auto-follow, counts only).

## Files Touched
src/core/types/blog.types.ts; src/core/types/blog-repository.types.ts; src/core/types/blog-service.types.ts; src/core/repositories/blog.repository.ts; src/core/repositories/blog.repository.followers.test.ts (new); src/core/services/blog.service.ts; src/features/follow/follow.types.ts (new); src/features/follow/follow.api.ts (new); src/features/follow/follow.api.test.ts (new); src/features/follow/follow.logic.ts (new); src/features/follow/follow.logic.test.ts (new); src/features/follow/followStore.ts (new); src/features/follow/followStore.test.tsx (new); src/features/follow/components/FollowButton.tsx (new); src/features/follow/components/FollowButton.test.tsx (new); src/design-system/patterns/reader/reader.logic.ts; src/design-system/patterns/reader/reader.test.ts; src/design-system/gallery/entries/reader.tsx; src/features/blog/components/BlogReaderFrame.tsx; src/features/blog/components/BlogReaderFrame.test.tsx; src/features/blog/pages/BlogDetailPage.tsx; src/features/blog/pages/BlogDetailPage.follow.test.tsx (new); src/features/authors/components/AuthorArchiveHero.tsx; src/features/authors/components/AuthorArchiveHero.test.tsx (new); src/features/authors/pages/AuthorArchivePage.test.tsx; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/reader.md; design-system/pages/author-archive.md; docs/agent-guides/domain.md

## Patterns to Follow
- 429 wait and default: `src/features/search/search.logic.ts:26-33`; `ApiError.retryAfterMs`: `src/core/services/api.service.ts:11-27`.
- Return destination after sign-in: `src/features/auth/pages/LoginPage.tsx:97-100,135-143`; `normalizeRedirectTo`: `src/features/auth/utils/googleSso.ts:3-20`.
- `ProfileHeader` stats and actions: `src/design-system/patterns/account/ProfileHeader.tsx:50-66`.
- Reader region rules and their test: `src/design-system/patterns/reader/reader.logic.ts:355-417`.
- jsdom hook tests: `src/features/home/useMostReadPosts.test.tsx:1-14`.

## Risks
- **Reader rule tension:** the design system keeps the opening metadata free of feedback (`reader.logic.ts:386-397`, `ReaderFrame.tsx:16-21`). Follow is mapped explicitly to `metadata` as an author action; the guard test for reactions/share is unchanged. If the owner reads Follow as "a row of buttons", the alternative is only the end block (E2-FE-03) — Open Question.
- **Cached public profile:** `getPublicAuthorProfile` is cached (`blog.repository.ts:898-915`); without the invalidation a revisit shows the old count. Step 5 drops the key on every toggle.
- **Rate limit per IP** (E2-BE-02 D8): readers behind one NAT share 10 + 1/3 s; the 429 path is the safety net.
- **Header row width at 320 px:** the metadata row (avatar, name, date, updated, View archive, Follow) wraps; the owner checks it.
- Shared files with other E2 FE tickets and merge order:
  - `BlogReaderFrame.tsx`, `BlogDetailPage.tsx`, `reader.logic.ts`, `reader.test.ts`, `ReaderFrame.tsx` (03 only) — E2-FE-03 in the same bundle, after this ticket.
  - `followStore`/`FollowButton` — consumed by E2-FE-03.
  - `blog.types.ts`, `blog.repository.ts`, `blog.service.ts` — E2-FE-06 adds feed calls in its own `src/features/feed` files and does not edit these; no overlap expected.
  - Not touched here: `Navbar.tsx`, `App.tsx`, `UserMenu.tsx`, `Routes.tsx`, `urls.mjs`.
  - Ledger, coverage report, `domain.md`, `reader.md` — other bundles. B2-FE-2 merges after B2-FE-1 in wave 1.

## Verification
`yarn test src/features/follow src/features/blog src/features/authors src/core/repositories src/design-system/patterns/reader` ; `yarn test scripts/seo` (bundle gate; no gateway change) ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E2-BE-02: follow/unfollow from a post and from the author page (count changes; a second tab after reload agrees); as a guest click Follow on a post with `?x=1#comments`, sign in by password, by Google and through email verification (returns to the same URL including `?x=1#comments`, button ready, not followed; if Google or verification drops the query or hash, file it against the BE redirect handling); click 12 times fast (429 message, button waits); your own post and author page (no button); stop the backend and click (rollback message); 320, 681, 768, 1001, 1440 px; light and dark; reduced motion; keyboard; VoiceOver hears "You follow {name}." once.

## ADR
- Decision: one per-page follow store with optimistic toggles, a Follow button in the post metadata and the author hero, guests sent to sign-in and back without auto-follow.
- Drivers: two or three buttons for one author on one page; the per-IP rate limit; the binding "no surprise" rule; the reader's region contract.
- Alternatives: per-button state (buttons disagree, duplicate GETs); auto-follow after sign-in (surprising, needs stored intent); Follow only at the end of the post (misses the roadmap's header placement).
- Why chosen: consistent state, one GET per author, smallest change to the reader contract.
- Consequences: a new `follow` reader element; a cache invalidation method on the repository.
- Follow-ups: none in E2.

## Open Questions
- Follow in the opening metadata vs the reader rule that keeps buttons out of it (`reader.logic.ts:386-397`). Recommendation: allow it as an author action (explicit `follow` element), keep reactions/share after the prose.
- Count format: full numbers ("1,204 followers") rather than "1.2k". Recommendation: full numbers while counts are small.
- Rate-limit numbers belong to E2-BE-02 (its OQ1); nothing to change here.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on every open question; these override anything above that conflicts.
- Schema S2 exactly as approved (migrations 000025, 000026, 000027); no other schema change in E2.
- Every open question in this plan takes the recommendation written in it.
- Signed-in readers: the language-order control moves into the account menu; guests keep it in the header. The bell shows from 681 px; below that the mobile-menu button carries an unread dot and the menu lists Notifications.
- The Follow button is allowed in the post header next to the author (the reader opening-metadata rule is relaxed for this one author action) and also appears in the end-of-post author block.
- Accepted gaps: a reader who followed after the first publish, or anyone after the 90-day purge, can be notified again on republish; feeds order by created_at like E1.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

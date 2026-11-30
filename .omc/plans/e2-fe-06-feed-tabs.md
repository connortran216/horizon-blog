# Plan: E2-FE-06 — Latest / For you / Following tabs on Home and `/blog`

Spec: `.omc/specs/deep-interview-e2-fe-06-feed-tabs.md`. Bundle B2-FE-4 `feed-tabs` (wave 2), one ticket, merged after B2-FE-3. Contract: E2-BE-05 API Contract. Line numbers are on `epic-horizon-e2` @ `4801343`; B2-FE-1 (for `ReadingPreferencesDialog`) lands first.

## Requirements Summary
- Feed client for `/feed/for-you` and `/feed/following` (`page`, `limit`, `language_priority` always sent), abortable.
- URL `feed` param rules (valid values only, guests stripped, page cleared).
- Tabs on Home (Signature + grid composition) and `/blog` (`BlogResultsList` + pagination, filters and Series shelf hidden).
- Divider rules per feed and flag; empty states from `personalized` / `has_follows`.

## Acceptance Criteria
1. AC1 — Tabs only for signed-in readers.
2. AC2 — URL rules.
3. AC3 — Request params.
4. AC4 — Divider rules.
5. AC5 — Empty states and Choose topics.
6. AC6 — Errors, 401, 429, offline; Latest unchanged.
7. AC7 — Gateway canonical for `feed`.
8. AC8 — Accessibility and layout (owner by eye).
9. AC9 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. API and mapping (AC3). `src/features/feed/feed.types.ts` (new): `FeedKind = 'for-you' | 'following'`, `ApiFeedResponse` exactly as the contract, `FeedPage` = `BlogPostSummariesPage` (`src/core/types/blog.types.ts:155-166`) + `feed`, `personalized?`, `hasFollows?`. `feed.api.ts` (new): `getFeed(kind, { page, limit, languagePriority, signal })` -> `apiService.get('/feed/for-you' | '/feed/following', { page, limit, language_priority })` with `language_priority` always one of `both|en|vi` (never `languagePriorityParam`, which drops `both`, `src/core/utils/language-priority.ts:13-16`). `feed.service.ts` (new): maps `data` with `mapApiPostSummaryToBlogSummary` (`src/core/utils/blog-mapping.utils.ts:93`), echo through `parseLanguagePriority`, flags as booleans or `undefined`. Tests `feed.service.test.ts`: `asks /feed/for-you with page, limit and language_priority both`, `asks /feed/following with vi`, `never sends an empty or undefined parameter`, `maps posts, total, echo and personalized`, `maps has_follows`, `forwards the abort signal`.
- [ ] 2. URL and divider logic (AC2, AC4). `src/features/feed/feedQuery.logic.ts` (new, pure): `readFeed(searchParams, { signedIn }) -> { feed: FeedKind | 'latest'; strip: string[] }` (invalid, empty or guest `feed` stripped; on a personal tab `q`, `tags`, `topic`, `language`, `sort` stripped for `/blog`), `writeFeed(searchParams, feed)` (removes `feed` for Latest, clears `page` and the filter keys), `feedDividerInput({ feed, personalized, echo, posts, page })` (`grouped: false` when `for-you` and `personalized === true`, else `true`), `feedEmptyState({ feed, personalized, hasFollows, total })` -> `'choose-topics-notice' | 'no-follows' | 'following-empty' | 'none'`. Tests `feedQuery.logic.test.ts`: `reads for-you and following`, `strips an empty, unknown or undefined feed`, `strips feed for a guest`, `strips blog filters on a personal tab`, `clears page and filters when switching tab`, `writes no feed param for Latest`, `draws no divider for a personalised For you`, `applies the E1 divider to Following and unpersonalised For you`, `picks the empty state from the flags`.
- [ ] 3. Hook (AC1, AC3, AC6). `src/features/feed/usePersonalFeed.ts` (new): inputs `{ feed, page, limit, enabled }`; waits for auth `status` to settle; one `AbortController` per request (aborted on change/unmount), request counter so only the latest answer lands; reads `priority` from `useLanguagePriority` and resets `page` on change via `useLanguageOrderPageReset` (`src/features/blog/useLanguageOrderPageReset.ts`); `retry()`; error kinds from `ApiError.status` (401 -> `signed-out`, 429 -> `rate-limited` with `retryAfterMs`, else `error`); `refetch()` for after preferences are saved. `src/features/feed/useFeedTab.ts` (new): reads/writes the URL through `readFeed`/`writeFeed` with `replace` for stripping and push for a user's tab change. Tests `usePersonalFeed.test.tsx` (jsdom, api mocked): `does nothing for Latest`, `waits for auth before asking`, `aborts the previous request when the tab changes`, `ignores a late answer`, `maps 401 to signed-out and 429 to rate-limited`, `refetches after preferences are saved`; `useFeedTab.test.tsx` (jsdom with `MemoryRouter`): `strips a guest's feed with replace`, `switching tab pushes the new feed without page`.
- [ ] 4. Tabs component and empty states (AC5, AC8). `src/features/feed/components/FeedTabs.tsx` (new): Chakra `Tabs` with the `tabStyle` approach of `src/features/profile/components/ProfilePostsSection.tsx:62-75,153-158`, `aria-label="Choose a list"`, index from the URL, `onChange` -> `writeFeed`; horizontally scrollable `TabList` at `base`; 44 px tabs. `components/FeedEmptyStates.tsx` (new): For you notice in a mounted `role="status"` with "Choose topics" opening `useReadingPreferencesDialog()` from B2-FE-1 and calling `refetch` on save; `EmptyState` for no follows and for following-empty, links to `/blog`; sign-in prompt for 401 with `from`. Tests `FeedTabs.test.tsx` (static markup): `renders three tabs with Latest selected by default`, `selects For you from the URL`, `names the tablist`; `FeedEmptyStates.test.tsx`: `renders the choose-topics notice in a mounted status region`, `renders the no-follows empty state with Browse blogs`, `renders the following-empty state`, `renders the sign-in prompt with the return path`.
- [ ] 5. `/blog` (AC1, AC2, AC4-AC6). `src/features/blog/pages/BlogPage.tsx:44-181`: `FeedTabs` above the toolbar for signed-in readers; on a personal tab hide `BlogFilterToolbar` (`:107-136`) and the Series shelf (`:138-148`) and feed `BlogResultsList` (`:150-179`) from `usePersonalFeed({ feed, page, limit: PAGE_SIZE })` with headings from the spec and `languageDivider` from `feedDividerInput`; `useBlogArchive` (`src/features/blog/useBlogArchive.ts:31-120`) gains an `enabled` flag; when false it skips the posts request and the popular-tags request and does not run its URL writers (search debounce `:76-93`, invalid-filter strip `:99-104`, language-order page reset `:106-110`), so `useFeedTab` is the only code writing the URL on a personal tab. Latest keeps every request and writer as today. Tests `src/features/blog/pages/BlogPage.feed.test.tsx` (new, static markup with hooks mocked): `shows no tabs to a guest`, `hides filters and the Series shelf on For you`, `renders the personal list with pagination`, `renders no divider for a personalised For you`; `useBlogArchive.filters.test.tsx` > `sends no request and writes no URL while disabled`.
- [ ] 6. Home (AC1, AC4, AC5). `src/features/home/pages/HomePage.tsx:78-391`: `FeedTabs` at the top of `#home-writing` (`:270-282`) for signed-in readers; on a personal tab the Signature + grid read from `usePersonalFeed({ feed, page: 1, limit: POST_LIMIT })` instead of `getPublishedArchivePosts` (`:98-137`, which then does not run), divider via `feedDividerInput` with the existing placement code (`:150-170`), headings from the spec, "See all blogs" (`:365-373`) -> `/blog?feed=<tab>` built with `URLSearchParams`; the For you notice / empty states replace the Signature block when applicable. TopicRow, Most read and the Series shelf unchanged. Tests `src/features/home/pages/HomePage.feed.test.tsx` (new, static markup): `shows no tabs to a guest and keeps today's list`, `fills the Signature and grid from For you`, `links See all to the blog with the same feed`, `shows the no-follows state on Following`.
- [ ] 7. Gateway pin (AC7). No gateway code change: `/` and `/blog` with any query are already `noindex-follow` with canonical `/` and `/blog` (`scripts/seo/urls.mjs:198-218`). Tests `scripts/seo/urls.test.mjs`: `keeps / canonical with feed=for-you`, `keeps /blog canonical with feed=following`. Do not run Prettier over `scripts/seo`.
- [ ] 8. Ledger and docs (AC9). Rows for `FeedTabs.tsx` (navigation-primitive), `FeedEmptyStates.tsx` (post-pattern), owner `E2-FE-06`; updated rows for `BlogPage.tsx`, `HomePage.tsx`; regenerate `coverage-report.md`; `design-system/pages/home.md` and `blog.md` (tabs, personal lists, hidden filters); `docs/agent-guides/domain.md` (feed rules: `language_priority` always sent on feeds, no filters on personal tabs, divider exception); `docs/agent-guides/project-reference.md` (`?feed=` on `/` and `/blog`, Source Map `src/features/feed`).

## Files Touched
src/features/feed/feed.types.ts (new); src/features/feed/feed.api.ts (new); src/features/feed/feed.service.ts (new); src/features/feed/feed.service.test.ts (new); src/features/feed/feedQuery.logic.ts (new); src/features/feed/feedQuery.logic.test.ts (new); src/features/feed/usePersonalFeed.ts (new); src/features/feed/usePersonalFeed.test.tsx (new); src/features/feed/useFeedTab.ts (new); src/features/feed/useFeedTab.test.tsx (new); src/features/feed/components/FeedTabs.tsx (new); src/features/feed/components/FeedTabs.test.tsx (new); src/features/feed/components/FeedEmptyStates.tsx (new); src/features/feed/components/FeedEmptyStates.test.tsx (new); src/features/blog/pages/BlogPage.tsx; src/features/blog/pages/BlogPage.feed.test.tsx (new); src/features/blog/useBlogArchive.ts; src/features/blog/useBlogArchive.filters.test.tsx; src/features/home/pages/HomePage.tsx; src/features/home/pages/HomePage.feed.test.tsx (new); scripts/seo/urls.test.mjs; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/home.md; design-system/pages/blog.md; docs/agent-guides/domain.md; docs/agent-guides/project-reference.md

## Patterns to Follow
- Invalid URL params dropped before any request: `src/features/blog/useBlogArchive.ts:95-104`; read/write helpers: `src/features/blog/blogArchiveQuery.logic.ts:20-84`.
- Divider from the echo: `src/features/blog/languageDivider.logic.ts:27-41`; Home placement: `src/features/home/pages/HomePage.tsx:150-170,377-390`.
- Tabs: `src/features/profile/components/ProfilePostsSection.tsx:5-17,62-70,153-158`.
- Abortable request + latest-answer guard: `src/features/search/useSiteSearch.ts`.
- Language-order page reset: `src/features/blog/useLanguageOrderPageReset.ts`.

## Risks
- **Personalised For you has no single language split** (interest part first, E2-BE-05 D2); no divider there. If the owner wants the divider back, E2-BE-05 would need to order language first (its OQ2) or return the boundary.
- **Omitted `language_priority` means the account preference** (E2-BE-05 D5); always sending it (including `both`) keeps the list equal to the header. A deliberate exception to E1's "never send both".
- **Skeleton while auth loads with `?feed=` in the URL** (accepted): a signed-in reader's reload on a personal tab shows the list skeleton until the session is restored; nothing is requested before then.
- **Feeds ignore filters** (E2-BE-05 D6); hiding the toolbar on personal tabs avoids a toolbar that does nothing.
- **"Newest" = `created_at`** (E2-BE-05 OQ1): an old draft published today can sit low in Following. Nothing to change in the FE.
- **Double request on mount for signed-in readers with `feed` in the URL:** avoided by waiting for auth and by disabling `useBlogArchive`/Home's latest load on personal tabs.
- Shared files with other E2 FE tickets and merge order:
  - `ReadingPreferencesDialog` / `useReadingPreferencesDialog` — from E2-FE-01 (merged in wave 1).
  - `scripts/seo/urls.test.mjs` — E2-FE-05 (private `/notifications`). B2-FE-3 merges first in wave 2, then this bundle.
  - `HomePage.tsx`, `BlogPage.tsx`, `useBlogArchive.ts` — only this ticket in E2.
  - **`Navbar.tsx` is not touched by this ticket**; tabs live in the page bodies.
  - Ledger, coverage report, `domain.md`, `project-reference.md`, `home.md`, `blog.md` — every bundle.

## Verification
`yarn test src/features/feed src/features/blog src/features/home` ; `yarn test scripts/seo` ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E2-BE-05: as a guest open `/?feed=for-you` (no tabs, param gone, one request); signed in with and without interests, with and without follows, with follows but no posts; switch language order on Following (divider, page 1); `/blog?feed=following&topic=ai&page=3` (filters and page gone); Choose topics from the notice (list refetches personalised); network panel shows `language_priority=both` on feed calls and no `feed=`; stop the backend (error + Try again); Home and `/blog` at 320, 681, 1001, 1440 px, light and dark, reduced motion, keyboard through tabs and pagination.

## ADR
- Decision: URL-driven tabs for signed-in readers on Home and `/blog`; personal tabs reuse each page's own list composition, hide filters on `/blog`, always send `language_priority`, and skip the divider for personalised For you.
- Drivers: one Home for everyone; the feed contract has no filters and a different default for `language_priority`; E1's divider assumes two runs.
- Alternatives: a separate `/feed` page (new route, gateway handling); disabled filters on personal tabs (controls that do nothing); a divider per run (needs boundaries the backend does not return).
- Why chosen: least new surface, honest controls, no false divider.
- Consequences: `useBlogArchive` gains an `enabled` flag; Home's latest load becomes conditional.
- Follow-ups: filters on feeds and a For you divider if E2-BE-05 adds them.

## Open Questions
- For you puts interest before language (E2-BE-05 OQ2), so no language divider there. Recommendation: accept; revisit with E2-BE-05 if readers miss the split.
- Personal tabs on `/blog` hide the filter toolbar and Series shelf (visible change). Recommendation: yes; filters on feeds would need E2-BE-05 to accept them.
- Always send `language_priority` (including `both`) on feed calls. Recommendation: yes.
- "Following, no follows" links to `/blog` because there is no author directory (Đợt 4). Recommendation: accept.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on every open question; these override anything above that conflicts.
- Schema S2 exactly as approved (migrations 000025, 000026, 000027); no other schema change in E2.
- Every open question in this plan takes the recommendation written in it.
- Signed-in readers: the language-order control moves into the account menu; guests keep it in the header. The bell shows from 681 px; below that the mobile-menu button carries an unread dot and the menu lists Notifications.
- The Follow button is allowed in the post header next to the author (the reader opening-metadata rule is relaxed for this one author action) and also appears in the end-of-post author block.
- Accepted gaps: a reader who followed after the first publish, or anyone after the 90-day purge, can be notified again on republish; feeds order by created_at like E1.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

# Plan: E1-FE-07 — Navbar search across posts, authors and topics

Spec: `.omc/specs/deep-interview-e1-fe-07-navbar-search.md`. Bundle B1-FE-5 `navbar-search` (wave 3), one ticket, merged after B1-FE-3. Contract: E1-BE-07 API Contract.

## Requirements Summary
- `GET /search` client with `q`, `limit=5`, optional `language_priority`, abortable.
- Query rules: trim, min 2 characters to request, max 100, 300 ms debounce, abort older, ignore late answers.
- Search popover from `sm`, panel at the top of the mobile menu below `sm`.
- Grouped results with links built by the shared helpers; "See all"; Enter to `/blog?q=`.
- Loading, empty, 429, error states; focus and live-region rules.

## Acceptance Criteria
1. AC1 — Placement by width; 320 px header unchanged.
2. AC2 — Request rules.
3. AC3 — Groups, links, counts, optional fields, "See all".
4. AC4 — Enter, close on choose/navigate, Escape and focus.
5. AC5 — States and retry.
6. AC6 — 320-1440 px, light/dark, keyboard, screen reader (owner).
7. AC7 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [x] 1. API and mapping (AC2, AC3). `src/features/search/search.types.ts` (new): `ApiSearchResponse` exactly as the contract (`query`, `language_priority`, `posts: { data: PublicPostSummaryRecord[]; total }`, `authors: { id; name; bio?; avatar_url?; post_count }[]`, `topics: { id; slug; name; description; post_count }[]`) and the mapped `SiteSearchResult` (`posts: BlogPostSummary[]`, `postTotal`, `authors: { id; name; avatarUrl?; postCount; href }[]`, `topics: { slug; name; postCount; href }[]`). `search.api.ts` (new): `search(q, { languagePriority, signal })` -> `apiService.get('/search', { q, limit: 5, language_priority }, { authMode: 'optional', allowGuestFallback: true, signal })` (public options as `src/features/reader-interactions/reader-interactions.api.ts:11-14`). `search.service.ts` (new): maps posts with `mapApiPostSummaryToBlogSummary` (`src/core/utils/blog-mapping.utils.ts:78`, which after E1-FE-02 maps `topic`/`language`), author `href` with `toPublicAuthorPath(id, name)` (dropping an author whose id is out of range, which that helper refuses), topic `href` with `toPublicTopicPath(slug)` (dropping a non-slug), missing arrays as `[]`. Tests `src/features/search/search.service.test.ts`: `asks /search with q, limit 5 and no language_priority for both`, `sends language_priority=vi`, `maps posts, authors and topics with their links`, `treats a missing group as empty`, `drops an author or topic whose link cannot be built`, `forwards the abort signal`.
- [x] 2. Query rules (AC2, AC5). `src/features/search/search.logic.ts` (new, pure): `SEARCH_MIN_CHARS = 2`, `SEARCH_MAX_CHARS = 100`, `SEARCH_DEBOUNCE_MS = 300`, `searchQuery(input) -> { q, requestable }`, `searchStatus({ input, loading, error, result }) -> 'hint' | 'loading' | 'results' | 'empty' | 'rate-limited' | 'error'` (429 from `ApiError.status`), `searchAnnouncement(result)`, `fullSearchPath(q)` -> `/blog?q=` with `URLSearchParams`. `src/features/search/useSiteSearch.ts` (new): input state, debounce timer, one `AbortController` per request (aborted on the next query and on unmount), a request counter so only the latest answer is applied, `retry()`. Tests `search.logic.test.ts`: `does not request below 2 characters`, `trims and caps at 100 characters`, `maps a 429 to rate-limited and other failures to error`, `announces only the non-empty groups`, `builds the full search path with an encoded query`; `useSiteSearch.test.tsx` (service mocked, `vi.useFakeTimers()`, jsdom harness `// @vitest-environment jsdom` + `createRoot` + `act` as `worktrees/b0-fe-4/src/features/home/useMostReadPosts.test.tsx:1-14`): `waits 300 ms after the last keystroke`, `aborts the previous request when the query changes`, `ignores a late answer for an older query`, `retry repeats the last query`.
- [x] 3. Panel (AC3-AC5). `src/features/search/components/SearchPanel.tsx` (new): `Field label="Search Horizon" labelHidden` + `Input type="search" maxLength={100}` (`onKeyDown` Enter -> `navigate(fullSearchPath(q))` + `onDone()`; ArrowDown focuses the first result), a `Box role="status"` live region, then `SearchResults`. `components/SearchResults.tsx` (new): groups "Blogs" (title `ActionLink`, metadata line: author, `postLanguageLabel` and topic name when present), "Authors" (`AuthorIdentity` with `profileHref`, count), "Topics" (link, count), "See all" link when `postTotal > posts.length`; empty, 429 and error copy with `RetryAction`. Every link calls `onDone()` on click. Tests `src/features/search/components/SearchResults.test.tsx` (static markup): `renders the three groups with their links`, `hides an empty group`, `shows a post's language and topic only when present`, `shows See all when more blogs exist`, `shows the no-results line with a link to search all blogs`, `shows the rate-limit message without a retry`, `shows the error with Try again`; `SearchPanel.test.tsx`: `labels the field and caps it at 100 characters`, `renders the hint below 2 characters`.
- [x] 4. Header and mobile menu (AC1, AC4, AC6). `src/features/search/components/NavbarSearch.tsx` (new): Chakra `Popover` (`placement="bottom-end"`, `returnFocusOnClose`, `initialFocusRef` on the field) with an `IconButton` trigger (`label="Search Horizon"`, `FiSearch`), content width `{ base: 'calc(100vw - 32px)', md: '480px' }` and `bg="bg.elevated"` as `AnalyticsDateRangeFilter.tsx:89`; closes on route change. `src/app/layouts/Navbar.tsx`: `<NavbarSearch display={{ base: 'none', sm: 'inline-flex' }} />` first in the right group (`:321-323`, before E1-FE-04's language menu); `<SearchPanel onDone={onClose} />` at the top of the mobile panel (`:372`). The 320 px gutter override (`:248`) is untouched. Tests: `shell.test.tsx` > `hides the search button below sm and shows it from sm`, and the B-1 test (`:186-202`) unchanged; `Navbar.mobile.test.tsx` > `puts the search field at the top of the mobile menu`; `NavbarSearch.test.tsx` > `names the trigger and wires aria-expanded`.
- [x] 5. Ledger and docs (AC7). `design-system/component-inventory.md` rows for `NavbarSearch.tsx`, `SearchPanel.tsx`, `SearchResults.tsx` (category `navigation-primitive`/`post-pattern`, owner `E1-FE-07`); regenerate `coverage-report.md`. `docs/agent-guides/project-reference.md` Source Map: `src/features/search`; `docs/agent-guides/domain.md`: search rules (min 2, debounce, Enter to `/blog?q=`).

## Files Touched
src/features/search/search.types.ts (new); src/features/search/search.api.ts (new); src/features/search/search.service.ts (new); src/features/search/search.service.test.ts (new); src/features/search/search.logic.ts (new); src/features/search/search.logic.test.ts (new); src/features/search/useSiteSearch.ts (new); src/features/search/useSiteSearch.test.tsx (new); src/features/search/components/SearchPanel.tsx (new); src/features/search/components/SearchPanel.test.tsx (new); src/features/search/components/SearchResults.tsx (new); src/features/search/components/SearchResults.test.tsx (new); src/features/search/components/NavbarSearch.tsx (new); src/features/search/components/NavbarSearch.test.tsx (new); src/app/layouts/Navbar.tsx; src/app/layouts/shell.test.tsx; src/app/layouts/Navbar.mobile.test.tsx; design-system/component-inventory.md; design-system/coverage-report.md (generated); docs/agent-guides/project-reference.md; docs/agent-guides/domain.md

## Patterns to Follow
- Debounced query input: `src/features/blog/useBlogArchive.ts:49-69`.
- Popover in the app: `src/features/author-analytics/components/AnalyticsDateRangeFilter.tsx:79-92`.
- Hidden-below-`sm` header control and the mobile menu: `src/app/layouts/Navbar.tsx:330-337,356-383`; Escape and focus return: `Navbar.tsx:120-141`.
- Public optional-auth requests: `reader-interactions.api.ts:11-14`; abort via `signal`: `api.service.ts:118-125`.
- Feature layering with a lazy singleton service: `src/features/access-management/access-management.service.ts:17-22`.

## Risks
- Rate limit (60 per minute per client, E1-BE-07 D8): debounce plus a 2-character floor keep normal typing well under it; a 429 shows a message and never retries on its own.
- Two engines (E1-BE-07 Open Question 1): a typo finds blogs but not an author; the no-results line still offers the full blog search.
- Header crowding from `sm` to `lg` (search, language order, theme, Write, account). Owner checks 640 and 768 px; if it does not fit, the language-order button moves into the account/mobile menu at `sm` and returns at `md` (decided at the check, not now).
- Shell importing a feature: `Navbar.tsx` will import `NavbarSearch` and `SearchPanel` from `src/features/search`, while `src/app/layouts/nav-links.ts:14-17` says the shell may not import from `features`. The rule is not enforced by ESLint and is already broken once (`Navbar.tsx:46` imports `features/editor/editor.window`). Recommendation: accept the one import (the panel is the feature); if the owner wants the rule kept, the two components move to `src/app/layouts` and only the API and logic stay in the feature (Open Question).
- `toPublicAuthorPath` throws for ids above the database range (`public-author-code.test.ts:170`); the service drops such authors instead of crashing the panel.
- Shared files with other E1 FE tickets and merge order:
  - `src/app/layouts/Navbar.tsx`, `shell.test.tsx`, `Navbar.mobile.test.tsx` — E1-FE-04 (language order). B1-FE-5 merges after B1-FE-3 and places the search button before the language menu.
  - `public-topic-path.mjs`, `post-language.mjs`, `blog-mapping.utils.ts` — E1-FE-02 (consumed, not edited).
  - `LanguagePriorityContext` — E1-FE-04 (consumed).
  - Ledger, coverage report, `project-reference.md`, `domain.md` — other bundles.
  - Wave 3 merge order: B1-FE-3, B1-FE-4, then this bundle last.

## Verification
`yarn test src/features/search src/app/layouts` ; `yarn test scripts/seo` (bundle gate; no gateway change) ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Owner, against a backend with E1-BE-07: type "go", "connor", "ai", a Vietnamese word with diacritics, a 1-character query plus Enter, a query with no match; type fast for ten seconds to see that only settled queries are sent (network panel); stop the backend to see the error and Try again; 320 (mobile menu), 640, 768, 1024, 1440 px in light and dark; keyboard only; VoiceOver hears one announcement per settled query and nothing while a query loads.

## ADR
- Decision: a popover search panel from `sm` and the same panel in the mobile menu below it, with plain link lists instead of an ARIA combobox, querying from 2 characters after 300 ms.
- Drivers: the 320 px header has no room; a combobox with grouped options, active-descendant and announcements is easy to get subtly wrong, and the repo's tests are mostly static markup with per-file jsdom (`src/design-system/CONVENTIONS.md:57-66`), which cannot exercise screen-reader behaviour; the backend rate limit.
- Alternatives: a dedicated `/search` page (adds a route and gateway handling for something the backend says is a typeahead); an always-visible field in the bar (does not fit); ARIA combobox (better arrow-key UX, higher risk).
- Why chosen: accessible with native semantics, one component for both widths, smallest change to the header.
- Consequences: arrow keys only jump from the field to the first result; Tab does the rest.
- Follow-ups: combobox behaviour if usage justifies it.

## Open Questions
- Measuring "number of searches" (`ROADMAP.md:118`): E1-BE-07 does not record queries and the analytics events endpoint only takes post-scoped reader events (`src/features/reader-interactions/reader-session.service.ts:43`). Changing that would be E1-BE-07 (a counter or log line on `GET /search`). Recommendation: count `GET /search` requests from the server access logs in E1; no code change.
- Shell import rule (`nav-links.ts:14-17`): accept `Navbar` importing the search panel from `src/features/search`, or move the two UI components into `src/app/layouts`? Recommendation: accept; there is precedent (`Navbar.tsx:46`) and no lint rule.
- Typo-tolerant author search is E1-BE-07 Open Question 1; nothing to change here either way.


## Owner-Side Decisions on Open Questions (2026-11-29)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on each open question; these override anything above that conflicts.
- Schema S1 as approved: no schema change beyond migrations 000023 and 000024.
- The ten seed topics are final: Engineering, AI, Product, Design, Career, Teamwork, Startup, Productivity, Learning, Life; slug is the lowercase name. Descriptions can be edited later in the admin screen.
- Language is detected by the AI in the publish-time job.
- Topics are hidden, never deleted; slugs never change.
- Every other open question takes the recommendation written in this plan.
- Any command or reindex that touches production data runs only with the owner's separate approval.

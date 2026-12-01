# Plan: E1-FE-05 — `/blog` filters: topic, language, sort

Spec: `.omc/specs/deep-interview-e1-fe-05-blog-filters.md`. Bundle B1-FE-3 `language-and-filters` (wave 3), implemented second, on top of E1-FE-04. Contracts: E1-BE-06 API Contract, E1-BE-04 `topic=` and `GET /topics`.

## Requirements Summary
- URL-held `topic`, `language`, `sort` on `/blog`, sanitised before sending, `page` cleared on change.
- Summaries path sends all three plus the language order; search path sends `topic` and `language`, never `sort` (sort disabled with a hint).
- `FilterBar` gains facets (Topic, Language) and their active chips; the existing sort select is used.
- Fallback notice from the echoed `sort`; no language divider under a language filter; Series shelf only on the unfiltered default view.
- Gateway: tests that filtered `/blog` stays `noindex-follow`, canonical `/blog`.

## Acceptance Criteria
1. AC1 — URL state, defaults omitted, page cleared, back/forward.
2. AC2 — Endpoint routing and parameters per path.
3. AC3 — Sanitising; valid unknown slug sent and shown.
4. AC4 — Topic options and failure tolerance.
5. AC5 — Most-read fallback notice.
6. AC6 — No divider under a language filter; sort disabled during search.
7. AC7 — Active chips, Clear all, Series shelf.
8. AC8 — Gateway noindex/canonical for filtered `/blog`.
9. AC9 — 320-1440 px, light/dark, keyboard (owner).
10. AC10 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [x] 1. Archive query model (AC1, AC3). `src/features/blog/blogArchiveQuery.logic.ts` (new, pure): `readArchiveFilters(searchParams) -> { topic?, language?, sort, invalidKeys }` (topic via `isTopicSlug`, language via `normalizePostLanguage`, sort in `latest|most_read`, default `latest`); `writeArchiveFilter(searchParams, key, value) -> URLSearchParams` (omits defaults, deletes `page`); `hasArchiveFilters({ q, tags, topic, language })`; `showsSeriesShelf({ page, q, tags, topic, language, sort, searchInput })`. Tests `blogArchiveQuery.logic.test.ts`: `reads valid filters`, `flags an unknown language, an unknown sort and a non-slug topic as invalid`, `omits defaults when writing`, `clears page on every filter change`, `shows the Series shelf only on page 1 of the default view`.
- [x] 2. Core options (AC2). `BlogArchiveOptions` (`src/core/types/blog.types.ts:150-156`) gains `topic?`, `language?`, `sort?`. `blog.repository.ts` `getPublishedPostSummaries` (`:295-304`) forwards `topic`, `language`, `sort` (non-default only); `searchPostRecords` (`:888-896`) forwards `topic` and `language` and never `sort`. `blog.service.ts` `getPublishedArchivePosts` (`:134-152`) keeps its routing (`q` or tags -> search) and returns `sort` from the echo on the summaries path (read in E1-FE-04 step 2). Tests: `blog.repository.language.test.ts` (from E1-FE-04) > `sends topic, language and sort to summaries`, `sends topic and language to search but never sort`, `omits sort=latest`; `blog.service.language.test.ts` > `keeps search routing when tags are set together with a topic`.
- [x] 3. FilterBar facets (AC4, AC6, AC7). `src/design-system/patterns/posts/discovery.logic.ts`: `FilterFacet { id; label; value; options: FilterSortOption[]; chipLabel?: string; removeLabel?: string }`; `activeFilterChips(state, facets = [])` (`:89-114`) appends one chip per facet whose value is not the first option, kind `'facet'`, after the query and tags; `hasActiveFilters(state, facets?)`; `noResultsNextAction` (`:170-174`) says "clear the filters" when facets or tags are active. `FilterBar.tsx`: props `facets?`, `onFacetChange?(id, value)`, `onRemoveFacet?(id)`, `sortDisabledHint?`; selects render beside the sort select in the existing control row (`:104-164`) with `Field label=... labelHidden`; the sort select is disabled with its hint wired through `Field`'s description when `sortDisabledHint` is set; facet chips use `onRemoveFacet`. Gallery: `src/design-system/gallery/entries/posts.tsx` FilterBar states `with filters` and `sort disabled`; `registry.ts` entries. Tests: `discovery.test.ts` > `lists facet chips after the query and tags`, `names the facet remove button`, `ignores a facet at its default`, `asks to clear the filters when a facet is active`; new `src/design-system/patterns/posts/FilterBar.facets.test.tsx` (static markup) > `renders a labelled select per facet`, `disables the sort select and describes why`, `renders a remove button for an active facet`.
- [x] 4. Hook (AC1-AC7). `src/features/blog/useBlogArchive.ts`: read the filters with step 1; on mount and on URL change, remove `invalidKeys` with `setSearchParams(next, { replace: true })` before loading; add `topic`, `language`, `sort` to the request (`:78-83`) and effect deps (`:109`); expose `topic`, `language`, `sort`, `appliedSort` (echo), `setTopic`, `setLanguage`, `setSort`, `removeFacet`; `clearAllFilters` (`:192-198`) also deletes `topic`, `language`, `sort`; `hasActiveFilters` (`:42`) includes topic and language; `languageFiltered = Boolean(language)` feeds E1-FE-04's divider placement; `sortApplies = !q && tags.length === 0`. Tests `src/features/blog/useBlogArchive.filters.test.tsx` (service mocked; jsdom harness `// @vitest-environment jsdom` + `createRoot` + `act` inside a `MemoryRouter`, as `worktrees/b0-fe-4/src/features/home/useMostReadPosts.test.tsx:1-14`): `sends topic, language and sort without a search`, `sends topic and language but not sort with a search`, `removes an invalid language from the URL and does not send it`, `clears every filter with Clear all`, `reports the applied sort from the response`.
- [x] 5. Page (AC4-AC7). `BlogFilterToolbar.tsx` maps the hook to `FilterBar`: facets Topic (options from `usePublicTopics()` of E1-FE-03, "Any topic" first, plus the applied slug when it is not offered, labelled with the name from `getPublicTopic(slug)` of E1-FE-02, or the slug itself on a 404) and Language; sort options Latest/Most read with `sortValue`; `sortDisabledHint` when `!sortApplies`. `BlogPage.tsx`: results eyebrow by sort, heading per the spec, the fallback notice (`Text role="status" recipe="metadata"`) when `sort === 'most_read' && appliedSort === 'latest'`, Series shelf via `showsSeriesShelf`, `languageFiltered` passed to the divider placement. Tests `BlogPage.test.tsx`: `offers Any topic and the topics with blogs`, `shows an applied unknown slug as the selected topic`, `shows the most-read fallback notice`, `disables sort during a search with its hint`, `hides the Series shelf while a topic filter is active`, `draws no language divider under a language filter`, and the existing `tag chips still toggle the filter in place and are buttons` stays green; `BlogPage.states.test.tsx` > `keeps the filter bar usable when the topic list fails`. The controls sit in `FilterBar`'s existing wrapping row (`FilterBar.tsx:104`, `flexWrap="wrap"`, each control `flex` with a basis), so they stack one per line at 320 px without new layout code (AC9, checked by the owner under Verification).
- [x] 6. Gateway check (AC8). No gateway code change. `scripts/seo/urls.test.mjs` > `consolidates filtered and tracking variants without indexing them` (`:89-110`) gains `/blog?topic=engineering`, `/blog?language=vi&sort=most_read` -> `kind: 'archive'`, `noindex-follow`, canonical `/blog`. Do not run Prettier on `scripts/seo`.
- [x] 7. Docs (AC10). `design-system/pages/blog.md` (Primary Actions, Layout, Content Notes): the three controls, which paths ignore sort, the fallback notice, the order-vs-filter wording; `docs/agent-guides/project-reference.md` `/blog` route line: the query parameters. Regenerate `design-system/coverage-report.md` (gallery states added).

## Files Touched
src/features/blog/blogArchiveQuery.logic.ts (new); src/features/blog/blogArchiveQuery.logic.test.ts (new); src/core/types/blog.types.ts; src/core/repositories/blog.repository.ts; src/core/repositories/blog.repository.language.test.ts; src/core/services/blog.service.ts; src/core/services/blog.service.language.test.ts; src/design-system/patterns/posts/discovery.logic.ts; src/design-system/patterns/posts/discovery.test.ts; src/design-system/patterns/posts/FilterBar.tsx; src/design-system/patterns/posts/FilterBar.facets.test.tsx (new); src/design-system/gallery/entries/posts.tsx; src/design-system/gallery/registry.ts; src/features/blog/useBlogArchive.ts; src/features/blog/useBlogArchive.filters.test.tsx (new); src/features/blog/components/BlogFilterToolbar.tsx; src/features/blog/pages/BlogPage.tsx; src/features/blog/pages/BlogPage.test.tsx; src/features/blog/pages/BlogPage.states.test.tsx; scripts/seo/urls.test.mjs; design-system/pages/blog.md; design-system/coverage-report.md (generated); docs/agent-guides/project-reference.md

## Patterns to Follow
- Filters in the query string, page reset, Clear all: `src/features/blog/useBlogArchive.ts:142-198`.
- Fully controlled discovery bar and its sort select: `FilterBar.tsx:38-59,146-163`; chip labels in pure logic: `discovery.logic.ts:83-114`.
- Endpoint routing by filter: `blog.service.ts:134-152`.

## Risks
- Search plus sort: a reader who searches loses the most-read order; the disabled select explains it. A real fix needs `sort` on `/search/posts` (Open Question).
- Facets change a design-system pattern used only by `/blog` today; the gallery and the existing `FilterBar` tests guard other uses.
- Two topic controls on `/blog` (E1-FE-03's link row and this select): different jobs, both labelled; owner checks they read clearly at 320 px.
- Sanitising writes to the URL with `replace` on load; it must not loop with the debounce effect (`useBlogArchive.ts:44-69`). The test `removes an invalid language from the URL and does not send it` asserts one request.
- Shared files with other E1 FE tickets and merge order:
  - `useBlogArchive.ts`, `BlogPage.tsx`, `BlogPage.test.tsx`, `BlogPage.states.test.tsx`, `BlogFilterToolbar.tsx` — E1-FE-04 (same branch, earlier), E1-FE-03 (merged).
  - `FilterBar.tsx`, `discovery.logic.ts`, `discovery.test.ts` — E1-FE-03 (tag wording, merged). This ticket rewrites `noResultsNextAction` again ("clear the filters").
  - `blog.types.ts`, repository, service and their tests — E1-FE-04 (same branch), E1-FE-02/03 (merged).
  - `scripts/seo/urls.test.mjs` — E1-FE-01, E1-FE-02 (merged), E1-FE-06 (wave 3, after this bundle).
  - Gallery `posts.tsx`/`registry.ts` — E1-FE-02, E1-FE-04.
  - Wave 3 merge order: B1-FE-3 first, then B1-FE-4, then B1-FE-5.

## Verification
`yarn test src/features/blog src/design-system/patterns/posts src/core` ; `yarn test scripts/seo` ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Owner, against a backend with E1-BE-06: pick each topic, each language, Most read; combine with a search and a tag; open `/blog?language=fr` (cleaned), `/blog?topic=no-such-topic` (empty); turn analytics off on the backend and pick Most read (notice); back/forward; 320, 768, 1024, 1440 px in light and dark; keyboard only.

## ADR
- Decision: keep the existing endpoint routing (search when `q` or tags, summaries otherwise) and disable sort on the search path; add facets to `FilterBar` rather than a second toolbar.
- Drivers: E1-BE-06 has no sort on search; the tag chips must keep their behaviour; one discovery bar.
- Alternatives: route tags-only filtering through `/posts/summaries?tags=` to allow sort (that endpoint ignores unknown tags and returns everything, `IMPLEMENTATION_PLAN.md:249`); client-side sorting of search results (forbidden: the frontend never re-sorts); a separate filter row component (two bars to keep in step).
- Why chosen: no behaviour change for existing filters, honest about what each path supports.
- Consequences: Most read applies only to browsing without search or tags.
- Follow-ups: if search sort is added in the backend, enable the select on the search path.

## Open Questions
- BE gap: `/search/posts` has no `sort` (E1-BE-06 per-endpoint table), so "Most read" cannot combine with a search or a tag filter. Changing that would be E1-BE-06. Recommendation: accept for E1; the disabled select explains it.
- None other. An applied slug outside the offered list (hidden or empty topic) is named through `GET /topics/{slug}` (E1-BE-04 resolves hidden topics too), so no extra backend field is needed.


## Owner-Side Decisions on Open Questions (2026-11-29)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on each open question; these override anything above that conflicts.
- Schema S1 as approved: no schema change beyond migrations 000023 and 000024.
- The ten seed topics are final: Engineering, AI, Product, Design, Career, Teamwork, Startup, Productivity, Learning, Life; slug is the lowercase name. Descriptions can be edited later in the admin screen.
- Language is detected by the AI in the publish-time job.
- Topics are hidden, never deleted; slugs never change.
- Every other open question takes the recommendation written in this plan.
- Any command or reindex that touches production data runs only with the owner's separate approval.

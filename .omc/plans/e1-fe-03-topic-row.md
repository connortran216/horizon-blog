# Plan: E1-FE-03 — Topic row on Home and `/blog`

Spec: `.omc/specs/deep-interview-e1-fe-03-topic-row.md`. Bundle B1-FE-2 `topic-pages` (wave 2), implemented second, on top of E1-FE-02. Contract: E1-BE-04 `GET /topics`.

## Requirements Summary
- `usePublicTopics` + `TopicRow` (link chips with counts, `post_count >= 1`, API order), self-hiding on loading, failure and empty.
- Placed after the Signature on Home and between the hero and the filter bar on `/blog`; links, not filters.
- Tag chips on `/blog` unchanged in behaviour; every user-facing tag string says "tag".

## Acceptance Criteria
1. AC1 — Topics with posts, API order, links with counts on both pages.
2. AC2 — Zero-post topics never shown; loading/failure/empty render nothing and block nothing.
3. AC3 — Placement on Home and `/blog`.
4. AC4 — Tag chips still filter in place; tag wording.
5. AC5 — 320-1440 px, light/dark, reduced motion (owner).
6. AC6 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. Data (AC1, AC2). `blog.repository.ts`: `getPublicTopics()` -> `apiService.get('/topics', undefined, PUBLIC_OPTIONAL_AUTH)` mapped to `PublicTopic[]` (`src/core/types/topic.types.ts` from E1-FE-02), cached under its own key like `getPopularTags` (`blog.repository.ts:924-951`); items with an invalid slug (`isTopicSlug`) or a non-integer `post_count` are dropped. `blog.service.ts` + `blog-service.types.ts`: `getPublicTopics()` (throws on failure, as `getPopularTags` `blog.service.ts:183-186`). Pure helper `topicsWithPosts(topics)` in `src/features/topics/topics.presentation.ts` (new): keeps `postCount >= 1`, keeps order, maps to `{ slug, name, count, href: toPublicTopicPath(slug) }`. Tests: `src/core/repositories/blog.repository.topics.test.ts` (from E1-FE-02) > `lists /topics and drops malformed items`; `src/features/topics/topics.presentation.test.ts` > `keeps only topics with posts, in the API order`, `builds each link from the slug`.
- [ ] 2. Hook (AC2). `src/features/topics/usePublicTopics.ts` (new): one request on mount, abort/cancel guard on unmount, returns `TopicLink[]`, `[]` while loading and on failure (`console.error` once), like `useMostReadPosts` (`worktrees/b0-fe-4/src/features/home/useMostReadPosts.ts:24-50`). Test `src/features/topics/usePublicTopics.test.tsx` (service mocked; jsdom harness of `worktrees/b0-fe-4/src/features/home/useMostReadPosts.test.tsx:1-14`: `// @vitest-environment jsdom`, `createRoot`, `act`): `returns topics with posts`, `returns [] on failure`, `ignores a response after unmount`.
- [ ] 3. Component (AC1, AC2, AC5). `src/features/topics/components/TopicRow.tsx` (new): props `{ topics, heading?: string }`; returns `null` for an empty list; otherwise `Reveal` + `Eyebrow` "Topics" (+ `Heading as="h2" recipe="sectionTitle"` when `heading` is given, else `aria-label="Browse by topic"` on the list) + `Box as="ul"` of `Chip href` items inside `Stagger`; the count in a muted `Box as="span"` and the chip's `aria-label` "{name}, {n} blog(s)" (`pluralise`). Tests `src/features/topics/components/TopicRow.test.tsx` (static markup): `renders nothing for no topics`, `renders each topic as a link to its page with its count`, `names each link with its count`, `labels the row Browse by topic`.
- [ ] 4. Home (AC1-AC3). `src/features/home/pages/HomePage.tsx` (as merged from B0-FE-4, `worktrees/b0-fe-4/src/features/home/pages/HomePage.tsx:265-292`): `const topics = usePublicTopics()`; render `<TopicRow topics={topics} heading="Browse by topic" />` after the Signature branch and before `<MostReadSection />`. Tests: `HomePage.order.test.tsx` > `places the topic row after the Signature and before Most read`; new `HomePage.topics.test.tsx` > `renders no topic row when the topic request fails`, `renders the page when topics never arrive` (service mocked as `HomePage.mostRead.test.tsx`).
- [ ] 5. `/blog` (AC1, AC3, AC4). `src/features/blog/pages/BlogPage.tsx`: `usePublicTopics()` and `<TopicRow topics={topics} />` between `<BlogArchiveHero />` and `<BlogFilterToolbar ... />` (`:69-71`). Tests in `BlogPage.test.tsx`: `renders topic links between the hero and the filters`, and the existing `topic chips still toggle the filter in place and are buttons` (`:51`) renamed to `tag chips still toggle the filter in place and are buttons` with the same assertions.
- [ ] 6. Tag wording (AC4). Replace user-facing "topic" with "tag" for tags: `src/design-system/patterns/posts/FilterBar.tsx:167,170-171,181` and its doc comments `:4,9,40,43`; `discovery.logic.ts:109,172`; `content.logic.ts:393`; `src/features/blog/useBlogArchive.ts:126`; `BlogFilterToolbar.tsx:2,26,67`; `BlogArchiveHero.tsx:6,47-50`. Code identifiers (`topicPresentation` on `PostCard.tsx:72`) stay, to keep the diff to copy. Tests (every existing assertion on the old wording, found by searching the test files): `src/design-system/patterns/posts/discovery.test.ts:63` expects "Remove the python tag filter"; `content.test.ts:189,201` expect "3 more tags" / "1 more tag"; `src/features/blog/pages/BlogPage.states.test.tsx:90` expects "Try a broader phrase, or clear the tag filters.", `:95-101` (renamed `replaces the tag chips with a retry when only the tag list failed`) expects "The tag list could not load right now.", "We could not load the tag list." and "Try to load the tag list again"; new `discovery.test.ts` > `asks to clear the tag filters when nothing matched`; new `src/design-system/patterns/posts/FilterBar.copy.test.tsx` (static markup) > `labels the chips Tags`. Test names that say "topic" for tags (`discovery.test.ts:32,39,80`, `home-discovery.render.test.tsx:41`) are renamed to say "tag"; their assertions do not change.
- [ ] 7. Ledger and docs (AC6). `design-system/component-inventory.md` row for `src/features/topics/components/TopicRow.tsx` (category `post-pattern`, owner `E1-FE-03`); regenerate `coverage-report.md`. `design-system/pages/home.md` (Layout and Hierarchy) and `design-system/pages/blog.md` (Layout) describe the row, its placement and its self-hiding; `blog.md` Content Notes: tags are "tags", topics are "topics".

## Files Touched
src/core/repositories/blog.repository.ts; src/core/repositories/blog.repository.topics.test.ts; src/core/services/blog.service.ts; src/core/types/blog-service.types.ts; src/core/types/blog-repository.types.ts; src/features/topics/topics.presentation.ts (new); src/features/topics/topics.presentation.test.ts (new); src/features/topics/usePublicTopics.ts (new); src/features/topics/usePublicTopics.test.tsx (new); src/features/topics/components/TopicRow.tsx (new); src/features/topics/components/TopicRow.test.tsx (new); src/features/home/pages/HomePage.tsx; src/features/home/pages/HomePage.order.test.tsx; src/features/home/pages/HomePage.topics.test.tsx (new); src/features/blog/pages/BlogPage.tsx; src/features/blog/pages/BlogPage.test.tsx; src/features/blog/pages/BlogPage.states.test.tsx; src/features/blog/useBlogArchive.ts; src/features/blog/components/BlogFilterToolbar.tsx; src/features/blog/components/BlogArchiveHero.tsx; src/design-system/patterns/posts/FilterBar.tsx; src/design-system/patterns/posts/discovery.logic.ts; src/design-system/patterns/posts/discovery.test.ts; src/design-system/patterns/posts/content.logic.ts; src/design-system/patterns/posts/content.test.ts; src/design-system/patterns/posts/home-discovery.render.test.tsx; src/design-system/patterns/posts/FilterBar.copy.test.tsx (new); design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/home.md; design-system/pages/blog.md

## Patterns to Follow
- Self-hiding Home block: `worktrees/b0-fe-4/src/features/home/components/MostReadSection.tsx:29-60` and hook `worktrees/b0-fe-4/src/features/home/useMostReadPosts.ts:24-50`.
- Link chip: `Chip` with `href` (`src/design-system/components/status/Chip.tsx:16-20,34-49`).
- Cached public list in the repository: `getPopularTags` (`blog.repository.ts:924-951`).

## Risks
- Late appearance shifts the content below the Signature on Home (and below the hero on `/blog`) when the row arrives. Same trade as "Most read", accepted for a tiny request; owner checks it on a slow connection.
- Two topic surfaces on `/blog` after E1-FE-05 (this row of links and E1-FE-05's filter select): different jobs (go to the topic page vs narrow this list). E1-FE-05 keeps the row unchanged.
- Copy rename touches design-system strings asserted in existing tests; every changed assertion is listed in step 6 so the suite catches a missed string.
- Shared files with other E1 FE tickets and merge order:
  - `blog.repository.ts`, `blog.service.ts`, types — E1-FE-02 (same branch, earlier), E1-FE-04, E1-FE-05.
  - `HomePage.tsx` and its order test — E1-FE-04 (language priority and divider).
  - `BlogPage.tsx`, `BlogPage.test.tsx`, `useBlogArchive.ts`, `BlogFilterToolbar.tsx` — E1-FE-04, E1-FE-05.
  - `FilterBar.tsx`, `discovery.logic.ts`, `content.logic.ts` — E1-FE-05 (filters), E1-FE-04 (language metadata item).
  - `usePublicTopics.ts` — reused by E1-FE-05 for the topic filter options.
  - Ledger, coverage report, `home.md`, `blog.md` — all bundles.
  - Order: inside B1-FE-2, E1-FE-02 then this ticket; B1-FE-3 (wave 3) starts from the merged B1-FE-2.

## Verification
`yarn test src/features/topics src/features/home src/features/blog src/design-system/patterns/posts src/core` ; `yarn test scripts/seo` (bundle gate; this ticket changes no gateway file) ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Owner: Home and `/blog` at 320, 768, 1024, 1440 px in light and dark, with reduced motion on and off; with the backend's topics endpoint stopped, both pages still render without the row.

## ADR
- Decision: the `/blog` topic row is navigation to topic pages; in-place topic filtering is E1-FE-05's.
- Drivers: E1-FE-03 ships in wave 2 with only E1-BE-04; a filter must also work on search results, which needs E1-BE-06 (`/search/posts` gains `topic` there).
- Alternatives: chips that toggle `?topic=` (would half-work in wave 2: fine without a search query, wrong with one); replacing the tag chips (contradicts "the /blog tag chips keep filtering in place").
- Why chosen: no wave-2 dependency on E1-BE-06; same component on Home and `/blog`.
- Consequences: `/blog` has a topic link row and, after E1-FE-05, a topic filter.
- Follow-ups: revisit after E2 "For you" tabs.

## Open Questions
- Measuring "click on the topic row" (`ROADMAP.md:117`): the analytics events endpoint only carries post-scoped reader events (`src/features/reader-interactions/reader-session.service.ts:43`, `reader-interactions.api.ts:25-30`), and no E1 BE spec adds a navigation event. Recommendation: do not track in E1; read `GET /topics/{slug}` and `/topics/*` page hits from the server logs. A tracked event would need a new BE ticket (not E1-BE-04).


## Owner-Side Decisions on Open Questions (2026-11-29)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on each open question; these override anything above that conflicts.
- Schema S1 as approved: no schema change beyond migrations 000023 and 000024.
- The ten seed topics are final: Engineering, AI, Product, Design, Career, Teamwork, Startup, Productivity, Learning, Life; slug is the lowercase name. Descriptions can be edited later in the admin screen.
- Language is detected by the AI in the publish-time job.
- Topics are hidden, never deleted; slugs never change.
- Every other open question takes the recommendation written in this plan.
- Any command or reindex that touches production data runs only with the owner's separate approval.

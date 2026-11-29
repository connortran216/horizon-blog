# Plan: E0-FE-07 — "Most read" block on Home

Bundle B0-FE-4 `home-trending` (wave 1). Spec: `.omc/specs/deep-interview-e0-fe-07-home-trending.md`.
Base: Home as it stands after E0-FE-01 (spec 029 landed, then recent blogs swapped above the Series shelf). Line numbers below marked "pre-029" are from `origin/main`; anchor by symbol.

## Requirements Summary
- Home shows a "most read" block between the Signature blog and the recent blogs, fed by `GET /posts/trending?limit=6` (E0-BE-02).
- Render only when `source === "most_read"` and the list is non-empty (3-6 items are still shown). If the source is `latest`, the request fails or is slow, or the list is empty, the block is absent: no gap, no error, no placeholder.
- Use the existing compact Home card (`StoryCard` -> `PostCard topicPresentation="compact"` from 029). Show the rank as position only, with no view counts, keep the backend order, and do not de-duplicate.
- The request runs alongside Home's other loads and never delays them. Dawn motion; 320-1440 px; light/dark; reduced motion.

## Acceptance Criteria
1. AC1 — With a most-read response, the block shows up to 6 posts in the returned order, between Signature and recent posts.
2. AC2 — With a latest-source response, a failed request, or an empty list, the block is absent and the page has no gap.
3. AC3 — No view count appears anywhere in the block.
4. AC4 — Home's other sections render without waiting for this request.
5. AC5 — Works at 320 to 1440 px, light and dark, normal and reduced motion.
6. AC6 — The owner has confirmed the heading copy in the preview.
7. AC7 — `yarn test`, `yarn lint`, `yarn format`, `yarn build` pass.

## Proposed Copy
- Eyebrow: `Most read`
- Heading (h2, `sectionTitle`): `What readers are reading this week`
- Fallback heading if the backend window is not a week: `The blogs readers keep coming back to`
- Card rank label (PostCard `label`, eyebrow position): `No. 1` ... `No. 6`
- No "See all" link: sorting `/blog` by most read is E1.
- This copy follows `design-system/pages/home.md` Content Notes ("blogs"/"writing", never "posts").

## Implementation Steps
- [x] 1. Types. In `src/core/types/blog.types.ts`, add `TrendingSource = 'most_read' | 'latest'` and `TrendingPosts { posts: BlogPostSummary[]; source: TrendingSource }`. In `src/core/types/blog-service.types.ts`, add `ApiTrendingPostsResponse { data: ApiPostSummary[]; limit: number; source: TrendingSource }` next to `ApiRelatedPostsResponse` (:49). Add `getTrendingPosts(limit?: number): Promise<RepositoryResult<TrendingPosts>>` to `IBlogRepository` (blog-repository.types.ts:43) and `getMostReadPosts(limit?: number): Promise<BlogPostSummary[]>` to `IBlogService` (blog-service.types.ts:69). (AC1, AC3)
- [x] 2. Repository. Add `ApiBlogRepository.getTrendingPosts(limit = 6)` in `src/core/repositories/blog.repository.ts`, modelled on `getRelatedPosts` (:466-500). It calls `apiService.get('/posts/trending', { limit }, { ...PUBLIC_OPTIONAL_AUTH, timeoutMs: TRENDING_TIMEOUT_MS })` (PUBLIC_OPTIONAL_AUTH at :58), maps items with `mapApiPostSummaryToBlogSummary`, keeps the order, passes `source` through, caches by `generateCacheKey('trending', { limit })`, and returns `success:false` on error. `TRENDING_TIMEOUT_MS = 3000` is the "slow" threshold: a late answer is treated as absent. (AC1, AC2, AC3)
  - Test `src/core/repositories/blog.repository.trending.test.ts`:
    - `requests /posts/trending with the limit and optional auth`
    - `maps items in returned order and keeps the source`
    - `drops view counts the backend may send` (raw item carries `view_count: 1234`, and the mapped summary has no count field)
    - `returns a failed result when the request rejects or times out`
- [x] 3. Service gate. Add `BlogService.getMostReadPosts(limit = 6)` in `src/core/services/blog.service.ts`, beside `getRelatedPosts` (:174-182). It returns `result.data.posts` only when `success && data.source === 'most_read'`, and otherwise `[]`. It never throws (try/catch -> `console.error` + `[]`). This keeps the source rule out of the UI. (AC2)
  - Test `src/core/services/blog.service.trending.test.ts` (repository mocked `as unknown as IBlogRepository`, as in blog.service.performance.test.ts:44):
    - `returns posts for a most_read source`
    - `returns [] for a latest source`
    - `returns [] when the repository fails`
    - `returns [] when the repository throws`
- [x] 4. Hook. Create `src/features/home/useMostReadPosts.ts` with `useMostReadPosts(): BlogPostSummary[]`. It follows the cancellation pattern in `usePublicSeriesList` (src/features/series/usePublicSeriesList.ts:34-58): its own `useEffect` with a `current` guard, initial `[]`, and no loading or error state exposed, so nothing can be awaited by the page. It stays separate from HomePage's `loadBlogPosts` effect (HomePage.tsx:84-117 pre-029). (AC4)
- [x] 5. Section component. Create `src/features/home/components/MostReadSection.tsx`. It returns `null` when the hook gives `[]`. Otherwise it renders `<Stack as="section" aria-labelledby="home-most-read-heading" gap={6}>` with a `Reveal duration="reveal"` header (`Eyebrow` + `Heading as="h2" recipe="sectionTitle"`, copy from Proposed Copy) and `<Grid columns={3} gap={8}><Stagger>{posts.map((post, i) => <StoryCard … label={`No. ${i + 1}`} coverTransition={false} />)}</Stagger></Grid>`. The header mirrors the recent-blogs block at HomePage.tsx:286-321 (pre-029). The `Reveal` lives inside the component, so an absent block leaves no empty wrapper in Home's `Stack gap={12}`. (AC1, AC2, AC5)
  - Test `src/features/home/components/MostReadSection.test.tsx` (`// @vitest-environment jsdom`, `createRoot` + `act`, as in BlogDetailPage.isolation.test.tsx:13-80; mock `getBlogService` from `../../../core`):
    - `renders six cards in the returned order with No. 1..No. 6`
    - `renders a shorter list of three`
    - `renders nothing for an empty list` (container `innerHTML === ''`; the service already maps latest/failure to `[]`)
    - `shows no view count` (no `/\bviews?\b|\breads?\b/i`, and no fixture count text)
    - `gives no card a view-transition-name`
- [x] 6. StoryCard props. In `src/features/home/components/StoryCard.tsx` (:21-44), add optional `label?: string` (forwarded to `PostCard label`, which already exists at PostCard.tsx:45-49) and `coverTransition?: boolean` (default `true`; when `false`, omit `coverTransitionName`). This prevents two elements sharing a `view-transition-name` when the most-read list repeats the Signature or a recent blog (see HomePage.tsx:120-129 pre-029). No design-system pattern changes. (AC1)
  - Test: extend `src/features/home/components/StoryCard.test.tsx` with `forwards the rank label` and `omits the cover transition name when coverTransition is false`.
- [x] 7. Home insertion. In `src/features/home/pages/HomePage.tsx`, inside `<Stack gap={12}>`, render `<MostReadSection />` directly after the closing `)}` of the `isLoading ? … : loadError ? … : signaturePost ? <HeroArchivePreview/> : <EmptyState/>` ternary. It goes before the `{!isLoading && !loadError && latestPosts.length > 0 ? (<Stack as="section" aria-labelledby="home-latest-heading">…` block, which E0-FE-01 places before `<Reveal><SeriesShelf/></Reveal>`. It renders unconditionally, independent of `isLoading`/`loadError`. Update the file header (:1-11 pre-029): five runs, and the most-read run may repeat a blog by design. (AC1, AC4)
  - Tests in `src/features/home/pages/HomePage.test.tsx`: add a jsdom `describe('Home most-read block')`. Keep the existing `renderToStaticMarkup` tests as they are. Mock `getBlogService` with `getPublishedPosts` resolving 4 summaries, and mock `SeriesShelf`/`usePublicSeriesList` to render a marker.
    - `places most read between the Signature and recent blogs`: DOM order Signature h2 < `#home-most-read-heading` < `#home-latest-heading` < Series marker. (AC1)
    - `leaves no element between Signature and recent blogs when most read is empty`: the Signature's next element sibling is the recent section. (AC2)
    - `renders Signature and recent blogs while trending never settles`: `getMostReadPosts` returns `new Promise(() => {})`, and both headings are present after `act`. (AC4)
- [ ] 8. Docs. In `design-system/pages/home.md`, update Layout (order: hero, Signature, Most read, Recent blogs, Series; most read is hidden when absent) and Core Components (`MostReadSection`). Record the 3 s threshold and the "position only, no counts" rule. (AC2, AC3)
- [ ] 9. Owner checks. These are not automatable here. Ask the owner to preview at 320/768/1440 px, in light and dark, with OS reduced motion on and off, and to confirm the heading copy. Record the result in the PR description. (AC5, AC6)
- [ ] 10. Gates: see Verification. (AC7)

## Files Touched
- src/core/types/blog.types.ts
- src/core/types/blog-service.types.ts
- src/core/types/blog-repository.types.ts
- src/core/repositories/blog.repository.ts
- src/core/repositories/blog.repository.trending.test.ts (new)
- src/core/services/blog.service.ts
- src/core/services/blog.service.trending.test.ts (new)
- src/features/home/useMostReadPosts.ts (new)
- src/features/home/components/MostReadSection.tsx (new)
- src/features/home/components/MostReadSection.test.tsx (new)
- src/features/home/components/StoryCard.tsx
- src/features/home/components/StoryCard.test.tsx
- src/features/home/pages/HomePage.tsx
- src/features/home/pages/HomePage.test.tsx
- design-system/pages/home.md

## Patterns to Follow
- Optional, non-fatal fetch: `ApiBlogRepository.getRelatedPosts` at src/core/repositories/blog.repository.ts:466-500 and `BlogService.getRelatedPosts` at src/core/services/blog.service.ts:174-182.
- Repository test with a spied `apiService.get`: src/core/repositories/blog.repository.performance.test.ts:70-125.
- Self-loading Home section: `SeriesShelf` (src/features/series/components/SeriesShelf.tsx:55-58 returns null when empty) and its hook at src/features/series/usePublicSeriesList.ts:34-58.
- Section header and card grid: HomePage.tsx:286-321 (pre-029).
- Compact card: `StoryCard` + `topicPresentation="compact"` (029 diff of StoryCard.tsx, PostCard.tsx).
- jsdom client render without testing-library: src/features/blog/pages/BlogDetailPage.isolation.test.tsx:13-80.

## Risks
- Duplicate `view-transition-name` when most read repeats the Signature or a recent blog. Mitigation: most-read cards omit the cover transition name (step 6), with a test.
- Layout shift: the block arrives after recent blogs have rendered and pushes them down, which matters if the reader already scrolled. Mitigation: the 3 s deadline bounds how late it can pop in. The block sits below the first screen and `Reveal` fades it. The spec accepts no reserved space.
- Empty wrapper gap: a `Reveal` around a null section still occupies a `Stack` slot (as `<Reveal><SeriesShelf/></Reveal>` does today). Mitigation: the `Reveal` stays inside `MostReadSection`, and the step 7 test checks adjacency.
- Merge order: this branch is cut before E0-FE-01 lands. Mitigation: rebase on the epic branch after B0-FE-1 merges. Insert by symbol, not line, and re-run the HomePage order test.
- Cache staleness: the repository cache could hold `latest` after the backend starts returning `most_read`. Mitigation: use the same TTL as the other summaries caches. This is acceptable for an editorial block.
- The backend is not deployed yet. Until E0-BE-02 ships, the request 404s, so the block is simply absent, which is safe.

## Verification
- `rtk yarn test src/core/repositories/blog.repository.trending.test.ts src/core/services/blog.service.trending.test.ts`
- `rtk yarn test src/features/home`
- `rtk yarn test`
- `rtk yarn lint`
- `rtk yarn format`
- `rtk yarn tsc --noEmit`
- `rtk yarn build` (the service interface changed)
- `yarn coverage:design-system` is not required: no design-system pattern changes.

## ADR
- Decision: keep the source gate in `BlogService.getMostReadPosts` (returns `[]` unless `most_read`), and load through a separate hook inside a self-hiding `MostReadSection`. Show the rank through the existing `PostCard label` prop.
- Drivers: no page blocking (AC4); absent means truly absent (AC2); no new card or pattern (spec constraint); Clean Architecture layering.
- Alternatives: (a) fetch inside HomePage's existing `loadBlogPosts` effect with `Promise.all`, rejected because it couples the Signature to the trending request. (b) A new `PostCard rank` prop or an `ol` grid, rejected: it needs a pattern change plus gallery and coverage work, and `Stagger` wraps each child in a `div`, which breaks `ol > li`. (c) Gate on `source` in the component, rejected because it leaks the API vocabulary into UI.
- Why chosen: it matches the `getRelatedPosts` precedent, and the UI stays a pure "list or nothing".
- Consequences: the rank is announced as eyebrow text ("No. 1") rather than list semantics. Errors are logged, never shown.

## Open Questions
- Is E0-BE-02's ranking window a week? If not, the heading switches to the fallback copy.
- Is 3 s the right "slow" threshold, or should it be the default 10 s request deadline?


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- Window is 7 days. A request slower than 3 seconds counts as no block.
- Heading copy as proposed, confirmed by the owner in the preview.
- Starts after B0-FE-3b has merged (shared blog types, repository and service).

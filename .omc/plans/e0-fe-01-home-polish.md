# Plan: E0-FE-01 — Land home editorial polish (029) and reorder Home

## Requirements Summary
- Land spec 029 (HOME-01..06) unchanged from the uncommitted working tree of `horizon-blog/.codex/worktrees/home-polish-B3` (read-only source).
- Bring the untracked `specs/029-home-editorial-polish/` (19 files) and `src/design-system/patterns/posts/home-discovery.render.test.tsx`.
- `AGENTS.md` hunk only if in 029's documented scope (decided below: excluded, reported).
- Then swap two Home sections: recent posts before the series shelf. No copy, count or section changes; no empty slots for E0-FE-07/E1.
- Yarn only; owner runs the dev server; gallery entries and DS coverage stay green.

## Acceptance Criteria
1. AC1 — The epic branch contains the 029 changes: the diff of the landed files against `origin/main` matches the source worktree's diff, apart from the reorder in AC3 and anything excluded under the `AGENTS.md` constraint.
2. AC2 — `specs/029-home-editorial-polish/` is present on the branch as the record of what was approved.
3. AC3 — On Home, the recent-posts section renders before the series shelf; a test asserts the order.
4. AC4 — No user-facing string differs from `origin/main` (checked by diffing string literals in the touched files).
5. AC5 — `yarn test`, `yarn lint`, `yarn format`, `yarn coverage:design-system` and `yarn build` pass.

## Grounding (verified 2026-11-28, read-only)
- Source HEAD = `06983f90aad1` = this branch HEAD (`git merge-base --is-ancestor` true). Patch applies with no conflicts expected.
- Source change set: 17 modified (+336/-56) + 2 untracked paths (`specs/029-home-editorial-polish/`, 19 files; `home-discovery.render.test.tsx`).
- AGENTS.md hunk (+1 line at AGENTS.md:52, "UI/UX or animation requests preserve existing copy ... verbatim"): no 029 README/spec/plan/tasks/ticket lists AGENTS.md as a deliverable (grep: only "read nearest AGENTS" in G1 steps). The same rule already lands in scope via `design-system/pages/home.md` (+"UI/UX polish preserves existing copy..."). Decision: EXCLUDE, report to owner.
- `rtk` rewrites `git diff` into a summary (no `diff --git` headers): the patch MUST be produced with `rtk proxy git ...`.

## Implementation Steps
- [ ] S1 Produce patch without touching the source (AC1). Commands (source side, read-only, no index refresh):
  `SRC=/Users/trantuancanh/Personal/work/horizon-blog/horizon-blog/.codex/worktrees/home-polish-B3`;
  `GIT_OPTIONAL_LOCKS=0 rtk proxy git -C $SRC diff --binary --no-ext-diff HEAD -- . ':(exclude)AGENTS.md' > <scratchpad>/029.patch`.
- [ ] S2 Gate and apply in e0-fe (AC1): `rtk proxy git apply --check <patch>`; `rtk proxy git apply --stat <patch>` must list exactly 16 files (17 minus AGENTS.md); then `git apply <patch>`.
- [ ] S3 Copy untracked files (AC1, AC2): `cp -R $SRC/specs/029-home-editorial-polish specs/` (expect 19 files: README, spec, plan, tasks, execution, tracking, signature-series-update, tickets/HOME-01..06/{spec,plan}); `cp $SRC/src/design-system/patterns/posts/home-discovery.render.test.tsx src/design-system/patterns/posts/`.
- [ ] S4 Parity check BEFORE the swap (AC1): for each of the 16 files + 20 untracked files, `cmp $SRC/<f> <f>`; all identical. `git diff --quiet -- AGENTS.md` (unchanged). Record output.
- [ ] S5 Run `yarn test` once on the pure 029 state (expect 029's own suite green; isolates regressions from the swap).
- [ ] S6 Swap sections (AC3) in `src/features/home/pages/HomePage.tsx` (post-029 line numbers): move the `<Reveal duration="reveal"><SeriesShelf /></Reveal>` block (287-289) to after the recent-posts conditional `{!isLoading && !loadError && latestPosts.length > 0 ? (...) : null}` (291-328), inside the same `<Stack gap={12}>` (238). Nothing else in JSX changes.
- [ ] S7 Update order-describing prose (non-string, AC3 consistency): HomePage.tsx header comment line 5 ("Signature story, Series discovery, and the latest writing") and anchor comment line 62 ("Signature, Series and recent blogs") -> new order; `design-system/pages/home.md` bullet "place the compact Series shelf after the hero and before Recent Blogs" -> "after Recent Blogs". Keep the run comment at 233-237 (still true).
- [ ] S8 Order test (AC3): new `src/features/home/pages/HomePage.order.test.tsx`, `// @vitest-environment jsdom`, client render with `createRoot` + `act` (pattern: BlogDetailPage.isolation.test.tsx:1-20, Navbar.mobile.test.tsx:17-18 `IS_REACT_ACT_ENVIRONMENT`). Mock `getBlogService` (partial `vi.mock('../../../core', importOriginal)`) to resolve >= 3 posts; mock `../../series/usePublicSeriesList` returning one series (pattern SeriesShelf.states.test.tsx:9-21). Stub whatever jsdom lacks for the hero (matchMedia / IntersectionObserver / canvas getContext) or mock `SynapseField` via the existing `vi.mock('../../../design-system', importOriginal)` approach (HomePage.test.tsx:11-31). Test name: `'renders recent posts before the Series shelf'`: `#home-latest-heading` exists and `compareDocumentPosition` shows it precedes the "View all series" link.
- [ ] S9 Existing test `HomePage.test.tsx` 'places Series discovery after the hero' still true (hero < series); leave as is.
- [ ] S10 AC4 string check: `rtk proxy git diff -U0 origin/main -- src design-system ':!*.test.*' | grep -E '^-' ` reviewed for removed/changed literals: expect none. Expected ADDED accessible strings (approved in 029, not changes): ``aria-label={`Read ${post.title}`}`` (SignatureStory), `aria-label="Series navigation"` and the `NN / NN` position counter (SeriesRail), gallery state name `'Home shelf'` (gallery only). Note "Updated" fact hidden on Home series cards (presentation, not copy).
- [ ] S11 Verification suite (AC5), see Verification.

## Files Touched
- specs/029-home-editorial-polish/ (19 new files, copied verbatim)
- src/design-system/patterns/posts/home-discovery.render.test.tsx (new, copied)
- design-system/pages/home.md (029 + order bullet)
- src/design-system/gallery/entries/posts.tsx
- src/design-system/gallery/entries/series.tsx
- src/design-system/gallery/registry.ts
- src/design-system/patterns/posts/PostCard.tsx
- src/design-system/patterns/posts/SignatureStory.tsx
- src/design-system/patterns/series/SeriesCard.tsx
- src/design-system/patterns/series/SeriesRail.tsx
- src/design-system/patterns/series/rail.logic.ts
- src/design-system/patterns/series/rail.test.ts
- src/design-system/patterns/series/series.render.test.tsx
- src/features/home/components/HeroArchivePreview.tsx
- src/features/home/components/StoryCard.tsx
- src/features/home/pages/HomePage.test.tsx
- src/features/home/pages/HomePage.tsx (029 + swap)
- src/features/home/pages/HomePage.order.test.tsx (new)
- src/features/series/components/SeriesShelf.tsx
- NOT touched: AGENTS.md

## Patterns to Follow
- jsdom client render: src/features/blog/pages/BlogDetailPage.isolation.test.tsx:1-20
- act environment: src/app/layouts/Navbar.mobile.test.tsx:17-18
- hook mock: src/features/series/components/SeriesShelf.states.test.tsx:9-21
- partial design-system mock: (post-029) src/features/home/pages/HomePage.test.tsx:11-31
- section ids: HomePage.tsx `LATEST_ANCHOR_ID`/`home-latest-heading` (post-029 :63, :304)

## Risks
- rtk-filtered diff written as patch -> `git apply` fails/corrupt. Mitigation: `rtk proxy`, `--check`, `--stat` count gate.
- Accidental write to source (index refresh). Mitigation: `GIT_OPTIONAL_LOCKS=0`, `-C $SRC` read-only commands only; `git -C $SRC status --short` before/after must be identical.
- Owner edits B3 between plan and execution. Mitigation: re-run `git -C $SRC diff --stat` and compare to 17 files +336/-56 before S1; stop if different.
- jsdom HomePage render drags in SynapseField/canvas/IntersectionObserver. Mitigation: stub or mock at the design-system boundary; keep stubs local to the test file.
- `coverage:design-system` may rewrite a date-only report line (execution.md HOME-06). Mitigation: revert date-only changes.
- E0-FE-07 edits HomePage.tsx later: this bundle merges first (spec).

## Verification
- `rtk yarn test src/features/home` and `rtk yarn test src/design-system/patterns`
- `rtk yarn test`
- `rtk yarn lint`
- `rtk yarn format`
- `rtk yarn tsc --noEmit`
- `rtk yarn coverage:design-system` (then `git status`; revert date-only report change)
- `rtk yarn build`
- `git -C $SRC status --short` identical to pre-run snapshot (source untouched)

## ADR
- Decision: transfer via `git apply` of a filtered binary patch + `cp` of untracked files; exclude AGENTS.md hunk.
- Drivers: source is read-only; AC1 needs byte parity; AGENTS.md not in 029 deliverables.
- Alternatives: cherry-pick a commit (requires committing in source: forbidden); `git stash`/worktree checkout of source branch (writes source); manual re-implementation (breaks parity).
- Why chosen: only option with zero source writes and verifiable parity (`cmp`).
- Consequences: no 029 commit history on the branch; AGENTS.md rule stays pending owner decision.

## Open Questions
- Should the AGENTS.md copy-preservation rule land separately (owner's call; excluded here as outside 029 scope)?


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- The `AGENTS.md` hunk is left out and not landed separately.
- Generate the patch with `rtk proxy git diff --binary` as planned.

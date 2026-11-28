# Deep Interview Spec: E0-FE-01 — Land home editorial polish (029) and reorder Home

## Metadata
- Interview ID: e0-fe-01-home-polish
- Epic / Bundle: E0 / B0-FE-1 `home-polish`
- Rounds: 2 (Round 0 topology + 1 frontier round, 3 questions)
- Mode: frontier
- Final Ambiguity Score: 10%
- Type: brownfield
- Generated: 2026-11-28
- Threshold: 0.2
- Threshold Source: default
- Initial Context Summarized: no
- Status: PASSED — pending approval

## Clarity Breakdown
| Dimension | Score | Weight | Weighted |
|-----------|-------|--------|----------|
| Goal Clarity | 0.95 | 0.35 | 0.3325 |
| Constraint Clarity | 0.90 | 0.25 | 0.2250 |
| Success Criteria | 0.85 | 0.25 | 0.2125 |
| Context Clarity | 0.85 | 0.15 | 0.1275 |
| **Total Clarity** | | | **0.90** |
| **Ambiguity** | | | **0.10** |

## Topology
| Component | Status | Description | Coverage |
|-----------|--------|-------------|----------|
| Land spec 029 | active | Bring the already-written home polish implementation onto the epic branch unchanged | AC1, AC2, AC4, AC5 |
| Reorder Home | active | Recent posts come before the series shelf | AC3 |

## Goal
The home editorial polish that the owner has already previewed and approved (spec 029, tickets HOME-01..06) is on `epic-horizon-e0`, and Home shows, in order: hero, Signature post, recent posts, series shelf.

## Constraints
- Spec 029 is landed as written. No redesign, no new visual decisions; the owner has seen the preview and accepted it.
- Source of the change: the uncommitted working tree of `horizon-blog/.codex/worktrees/home-polish-B3` (branch `codex/horizon-home-polish-B3-series-validation`, based on `origin/main`): 17 modified files, the new test `src/design-system/patterns/posts/home-discovery.render.test.tsx`, and the untracked directory `specs/029-home-editorial-polish/`.
- That worktree is read-only for this ticket: nothing is committed, reset, stashed or deleted there.
- Every user-facing string stays verbatim (029's own scope correction).
- The reorder swaps two sections only: no copy change, no change to how many posts or series are shown, no new section.
- The `AGENTS.md` edit inside the 029 diff is included only if it is part of 029's documented scope; otherwise it is left out and reported.
- Repo rules: Yarn only; the owner runs the dev server; design-system patterns changed by 029 keep their gallery entries and coverage.
- The most-read block (E0-FE-07) and the topic row (E1) are added later by their own tickets; this ticket must not reserve empty slots for them.

## Non-Goals
- Re-opening any HOME-01..06 decision.
- Hero copy or positioning changes.
- Tabs on the post list (E2), most-read block (E0-FE-07), topic row (E1).
- The cover-image error on cards (E0-FE-02).

## Acceptance Criteria
- [ ] AC1 — The epic branch contains the 029 changes: the diff of the landed files against `origin/main` matches the source worktree's diff, apart from the reorder in AC3 and anything excluded under the `AGENTS.md` constraint.
- [ ] AC2 — `specs/029-home-editorial-polish/` is present on the branch as the record of what was approved.
- [ ] AC3 — On Home, the recent-posts section renders before the series shelf; a test asserts the order.
- [ ] AC4 — No user-facing string differs from `origin/main` (checked by diffing string literals in the touched files).
- [ ] AC5 — `yarn test`, `yarn lint`, `yarn format`, `yarn coverage:design-system` and `yarn build` pass.

## Assumptions Exposed & Resolved
| Assumption | Challenge | Resolution |
|------------|-----------|------------|
| "Merge 029" means merging a branch | The work is uncommitted in a worktree | Copy the working-tree diff onto the epic branch |
| The result still needs a visual review | Has the owner seen it? | Yes, previewed and accepted; land as-is |
| Reordering is part of 029 | 029 preserves layout order | Separate, explicit two-section swap |

## Technical Context
- Source worktree: `horizon-blog/.codex/worktrees/home-polish-B3`, `git status` shows 17 modified files (+336/−56) under `src/design-system/patterns/{posts,series}`, `src/design-system/gallery`, `src/features/home`, `src/features/series/components/SeriesShelf.tsx`, `design-system/pages/home.md`, `AGENTS.md`.
- `specs/029-home-editorial-polish/` holds README, spec, plan, tasks, execution, tracking and per-ticket specs/plans for HOME-01..06.
- Section order lives in `src/features/home/pages/HomePage.tsx`.
- Same file is later touched by E0-FE-07 (wave 1), which is why this bundle merges first.

## Ontology (Key Entities)
| Entity | Type | Fields | Relationships |
|--------|------|--------|---------------|
| Spec 029 change set | core domain | 17 files, 1 new test, spec directory | applied to Epic branch |
| Home page | core domain | ordered sections | contains Hero, Signature, Recent posts, Series shelf |
| Source worktree | external system | uncommitted diff | read-only origin of the change set |

## Ontology Convergence
| Round | Entity Count | New | Changed | Stable | Stability Ratio |
|-------|-------------|-----|---------|--------|----------------|
| 1 | 3 | 3 | - | - | - |

## Interview Transcript
<details>
<summary>Full Q&A (2 rounds)</summary>

### Round 0
**Q:** Two parts — land the existing 029 code unchanged, and move recent posts above the series shelf?
**A:** Yes, two parts.

### Round 1 (frontier, 3 questions)
**Q1:** You have previewed 029 and accept the result, so it lands as-is with no further UI review?
**A1:** Yes, accepted.
**Q2:** Copy the uncommitted changes from the home-polish-B3 worktree onto the epic branch, leaving that worktree untouched?
**A2:** Yes.
**Q3:** Order after this ticket: hero, Signature, recent posts, series shelf; no copy or count changes?
**A3:** Yes.
**Ambiguity:** 10% (Goal 0.95, Constraints 0.90, Criteria 0.85, Context 0.85)
</details>

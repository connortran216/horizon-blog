# HOME-05 implementation plan

Spec: [spec.md](spec.md)
Status: user-approved local implementation; validation is recorded in ../../execution.md.
Architecture: compose existing feature wrappers and shared design-system patterns; opt-in presentation changes preserve other consumers.
Stack: React 18, TypeScript, Chakra UI, Framer Motion, Vite, Yarn 4.9.1.

## Files and ownership
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/series/SeriesRail.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/series/components/SeriesShelf.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/series/series.render.test.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/series/rail.test.ts`

## Ordered checklist
- [ ] G1: verify isolated bundle worktree, dependency evidence and source matches the v2 baseline; read nearest AGENTS/workflow/DESIGN and page guides.
- [ ] Add SeriesRail controlsPlacement: overlay | above with overlay as default. For above, render existing RailControl buttons in a right-aligned row outside the scroll viewport using current page and position state; do not duplicate paging logic.
- [ ] SeriesShelf selects above for the non-compact Home shelf only. Leave heading link and rail next-item peek intact; do not introduce external imperative ref control just to place arrows alongside heading.
- [ ] Extend series render tests for both placements and reuse drag/rail tests. Check 0,1,3,12 items, arrow disabled states and range announcements.
- [ ] Run `rtk yarn test src/design-system/patterns/series/series.render.test.tsx src/design-system/patterns/series/rail.test.ts src/design-system/patterns/series/drag.test.ts` from the bundle worktree; expect relevant tests pass. Add behavior regression coverage before changing navigation/state behavior; use browser evidence for layout/copy.
- [ ] Run `rtk yarn lint` and `rtk yarn tsc --noEmit`; record failures rather than claiming unrun checks pass.
- [ ] Run `rtk yarn coverage:design-system` when shared patterns change; final B3 runs `rtk yarn build` once after passing prerequisite checks.
- [ ] Inspect diff and record AC evidence, changed files and remaining risks; no commit without authorization.

## Acceptance-to-check mapping
- AC1 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC2 -> checklist steps above; verify: targeted render tests plus browser keyboard/touch checks; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC3 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.

## Risks
Using an above-rail row instead of embedding buttons in the external heading keeps control ownership inside SeriesRail.

## Execution record
Implemented in cumulative B3 worktree. See [integrated execution evidence](../../execution.md#home-05). Checklist items are not auto-checked: browser acceptance remains subject to the evidence matrix.

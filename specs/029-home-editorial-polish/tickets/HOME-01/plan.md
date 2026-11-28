# HOME-01 implementation plan

Spec: [spec.md](spec.md)
Status: user-approved local implementation; validation is recorded in ../../execution.md.
Architecture: compose existing feature wrappers and shared design-system patterns; opt-in presentation changes preserve other consumers.
Stack: React 18, TypeScript, Chakra UI, Framer Motion, Vite, Yarn 4.9.1.

## Files and ownership
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/design-system/pages/home.md`

## Ordered checklist
- [ ] G1: verify isolated bundle worktree, dependency evidence and source matches the v2 baseline; read nearest AGENTS/workflow/DESIGN and page guides.
- [ ] Use HomePage HERO_HEADLINE and HERO_EMPHASIS; change emphasis to working together. Replace supporting copy and remove the uppercase sign-off. Keep Explore the blog and existing writeHref/writeLabel authorization branching.
- [ ] Reduce mobile Stack gap and ContentContainer vertical padding using existing space tokens. Keep desktop full-field identity; do not impose a fixed content height or hide text to fit.
- [ ] Update only the Home page contract; capture before/after with real English and Vietnamese article fixtures.
- [ ] Run `rtk yarn test src/features/home/pages/HomePage.test.tsx` from the bundle worktree; expect relevant tests pass. Add behavior regression coverage before changing navigation/state behavior; use browser evidence for layout/copy.
- [ ] Run `rtk yarn lint` and `rtk yarn tsc --noEmit`; record failures rather than claiming unrun checks pass.
- [ ] Run `rtk yarn coverage:design-system` when shared patterns change; final B3 runs `rtk yarn build` once after passing prerequisite checks.
- [ ] Inspect diff and record AC evidence, changed files and remaining risks; no commit without authorization.

## Acceptance-to-check mapping
- AC1 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC2 -> checklist steps above; verify: targeted render tests plus browser keyboard/touch checks; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC3 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.

## Risks
Changing copy is editorial, not a backend contract. Screenshot comparisons, not string-only tests, establish visual improvement.

## Execution record
Implemented in cumulative B3 worktree. See [integrated execution evidence](../../execution.md#home-01). Checklist items are not auto-checked: browser acceptance remains subject to the evidence matrix.

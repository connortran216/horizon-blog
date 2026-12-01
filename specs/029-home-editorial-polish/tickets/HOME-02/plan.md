# HOME-02 implementation plan

Spec: [spec.md](spec.md)
Status: user-approved local implementation; validation is recorded in ../../execution.md.
Architecture: compose existing feature wrappers and shared design-system patterns; opt-in presentation changes preserve other consumers.
Stack: React 18, TypeScript, Chakra UI, Framer Motion, Vite, Yarn 4.9.1.

## Files and ownership
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.test.tsx`

## Ordered checklist
- [ ] G1: verify isolated bundle worktree, dependency evidence and source matches the v2 baseline; read nearest AGENTS/workflow/DESIGN and page guides.
- [ ] Remove CTA dependence on afterHeadline. Separate the CTA row from the headline-dependent Stagger and use existing Reveal with trigger=mount, delay=0 and duration=normal. Retain timing for decorative headline only.
- [ ] Add render/timing coverage that long headline timing cannot delay CTA and reduced policy introduces no translation/delay. Keep existing auth cases passing.
- [ ] Record a real-browser timeline as well as settled screenshots; verify keyboard access during entry.
- [ ] Run `rtk yarn test src/features/home/pages/HomePage.test.tsx src/design-system/motion/policy.test.ts` from the bundle worktree; expect relevant tests pass. Add behavior regression coverage before changing navigation/state behavior; use browser evidence for layout/copy.
- [ ] Run `rtk yarn lint` and `rtk yarn tsc --noEmit`; record failures rather than claiming unrun checks pass.
- [ ] Run `rtk yarn coverage:design-system` when shared patterns change; final B3 runs `rtk yarn build` once after passing prerequisite checks.
- [ ] Inspect diff and record AC evidence, changed files and remaining risks; no commit without authorization.

## Acceptance-to-check mapping
- AC1 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC2 -> checklist steps above; verify: targeted render tests plus browser keyboard/touch checks; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC3 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.

## Risks
The 400ms target is a proposed acceptance budget from component mount, not a network page-load promise.

## Execution record
Implemented in cumulative B3 worktree. See [integrated execution evidence](../../execution.md#home-02). Checklist items are not auto-checked: browser acceptance remains subject to the evidence matrix.

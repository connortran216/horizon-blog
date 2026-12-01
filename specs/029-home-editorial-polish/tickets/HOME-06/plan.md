# HOME-06 implementation plan

Spec: [spec.md](spec.md)
Status: user-approved local implementation; validation is recorded in ../../execution.md.
Architecture: compose existing feature wrappers and shared design-system patterns; opt-in presentation changes preserve other consumers.
Stack: React 18, TypeScript, Chakra UI, Framer Motion, Vite, Yarn 4.9.1.

## Files and ownership
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/motion/useMotionPolicy.ts`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/motion/PointerLight.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/motion/SignalLine.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/useCoverTransitionNavigate.ts`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/design-system/pages/home.md`

## Ordered checklist
- [ ] G1: verify isolated bundle worktree, dependency evidence and source matches the v2 baseline; read nearest AGENTS/workflow/DESIGN and page guides.
- [ ] Review motion after B1/B2/B3 changes using existing policy and primitives. Keep existing pointer light and cover transition unless a reproducible fault is found; route any defect back to its owning ticket rather than expanding this ticket into a motion rewrite.
- [ ] Use owner-provided running preview. Do not launch yarn dev/backend. Test actual theme toggle: CSS prefers-color-scheme alone did not change the live page during the previous audit.
- [ ] Run the verification matrix and collect evidence outside generated/source trees. Update Home docs to final accepted composition and record each remaining issue with reproduction and scope.
- [ ] Self-review integrated diff; do not push, merge, deploy or create review requests in this planning-only run.
- [ ] Run `rtk yarn test src/features/home src/design-system/patterns/posts src/design-system/patterns/series src/design-system/motion` from the bundle worktree; expect relevant tests pass. Add behavior regression coverage before changing navigation/state behavior; use browser evidence for layout/copy.
- [ ] Run `rtk yarn lint` and `rtk yarn tsc --noEmit`; record failures rather than claiming unrun checks pass.
- [ ] Run `rtk yarn coverage:design-system` when shared patterns change; final B3 runs `rtk yarn build` once after passing prerequisite checks.
- [ ] Inspect diff and record AC evidence, changed files and remaining risks; no commit without authorization.

## Acceptance-to-check mapping
- AC1 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC2 -> checklist steps above; verify: targeted render tests plus browser keyboard/touch checks; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC3 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC4 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.

## Risks
The previous audit quick checker reported 78 FAIL/32 WARN; full-screen section, no-carousel and no-reveal rules are not product acceptance gates. Dark mode and performance were not validated then.

## Execution record
Implemented in cumulative B3 worktree. See [integrated execution evidence](../../execution.md#home-06). Checklist items are not auto-checked: browser acceptance remains subject to the evidence matrix.

# HOME-03 implementation plan

Spec: [spec.md](spec.md)
Status: user-approved local implementation; validation is recorded in ../../execution.md.
Architecture: compose existing feature wrappers and shared design-system patterns; opt-in presentation changes preserve other consumers.
Stack: React 18, TypeScript, Chakra UI, Framer Motion, Vite, Yarn 4.9.1.

## Files and ownership
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/SignatureStory.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/components/HeroArchivePreview.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/discovery.test.ts`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/presentation.test.ts`

## Ordered checklist
- [ ] G1: verify isolated bundle worktree, dependency evidence and source matches the v2 baseline; read nearest AGENTS/workflow/DESIGN and page guides.
- [ ] Keep post.title intact; top-align the Signature grid and select the existing sectionTitle recipe for a bounded title scale if the current pageTitle still dominates. Validate longest current title before selecting final scale.
- [ ] Wrap only the cover surface with ActionLink to post.href and reuse handleLinkClick/useCoverTransitionNavigate. Do not nest anchors or alter coverTransitionName uniqueness.
- [ ] Extend discovery render coverage for matching hrefs, accessible cover link and focus. Verify normal/modified clicks, broken media and absent artwork in browser.
- [ ] Run `rtk yarn test src/design-system/patterns/posts/discovery.test.ts src/design-system/patterns/posts/presentation.test.ts` from the bundle worktree; expect relevant tests pass. Add behavior regression coverage before changing navigation/state behavior; use browser evidence for layout/copy.
- [ ] Run `rtk yarn lint` and `rtk yarn tsc --noEmit`; record failures rather than claiming unrun checks pass.
- [ ] Run `rtk yarn coverage:design-system` when shared patterns change; final B3 runs `rtk yarn build` once after passing prerequisite checks.
- [ ] Inspect diff and record AC evidence, changed files and remaining risks; no commit without authorization.

## Acceptance-to-check mapping
- AC1 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC2 -> checklist steps above; verify: targeted render tests plus browser keyboard/touch checks; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC3 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.

## Risks
SignatureStory is shared: review every call site before changing default typography; scope a prop to Home if consumers need the old presentation.

## Execution record
Implemented in cumulative B3 worktree. See [integrated execution evidence](../../execution.md#home-03). Checklist items are not auto-checked: browser acceptance remains subject to the evidence matrix.

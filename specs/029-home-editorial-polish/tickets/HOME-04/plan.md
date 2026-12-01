# HOME-04 implementation plan

Spec: [spec.md](spec.md)
Status: user-approved local implementation; validation is recorded in ../../execution.md.
Architecture: compose existing feature wrappers and shared design-system patterns; opt-in presentation changes preserve other consumers.
Stack: React 18, TypeScript, Chakra UI, Framer Motion, Vite, Yarn 4.9.1.

## Files and ownership
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/PostCard.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/components/StoryCard.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/components/StoryCard.test.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/discovery.test.ts`

## Ordered checklist
- [ ] G1: verify isolated bundle worktree, dependency evidence and source matches the v2 baseline; read nearest AGENTS/workflow/DESIGN and page guides.
- [ ] Add an explicit PostCard prop home topic presentation (proposed topicPresentation: default | compact, default default). In compact mode move the tag block below Heading, use tags.visible.slice(0,1), omit overflow chip; StoryCard alone opts in.
- [ ] Keep cardLinkOverlayStyle and metadata stacking intact; do not make informational chips pretend to filter. Preserve coverFit=contain.
- [ ] Extend default-versus-compact render tests and existing StoryCard tests. Verify grid title alignment, long Vietnamese titles, author/part links and focus in both themes.
- [ ] Run `rtk yarn test src/features/home/components/StoryCard.test.tsx src/design-system/patterns/posts/discovery.test.ts` from the bundle worktree; expect relevant tests pass. Add behavior regression coverage before changing navigation/state behavior; use browser evidence for layout/copy.
- [ ] Run `rtk yarn lint` and `rtk yarn tsc --noEmit`; record failures rather than claiming unrun checks pass.
- [ ] Run `rtk yarn coverage:design-system` when shared patterns change; final B3 runs `rtk yarn build` once after passing prerequisite checks.
- [ ] Inspect diff and record AC evidence, changed files and remaining risks; no commit without authorization.

## Acceptance-to-check mapping
- AC1 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC2 -> checklist steps above; verify: targeted render tests plus browser keyboard/touch checks; pass only when the exact condition in spec is met, not merely when a command exits zero.
- AC3 -> checklist steps above; verify: browser screenshot/interaction matrix plus source diff; pass only when the exact condition in spec is met, not merely when a command exits zero.

## Risks
A compact presentation is opt-in to avoid silently redesigning Blog, related posts and author archives.

## Execution record
Implemented in cumulative B3 worktree. See [integrated execution evidence](../../execution.md#home-04). Checklist items are not auto-checked: browser acceptance remains subject to the evidence matrix.

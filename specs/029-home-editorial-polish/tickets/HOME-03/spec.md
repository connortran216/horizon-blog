# HOME-03: Signature layout and cover navigation

Project: Horizon Blog
Service: frontend
Bundle: B2
Dependencies: HOME-02
Source: user Home UI/UX review and planning request, 2026-11-17/18, this chat.
Status: planned; human approval not recorded.

## Goal
Signature layout and cover navigation while preserving Horizon's editorial identity.

## Constraints and non-goals
Frontend only; existing React/Chakra/Framer Motion and semantic tokens. No API/auth/data schema, dependency, router, article content, global redesign, commit or deploy changes. Preserve unrelated work.

## Acceptance criteria
- AC1: Full original article title and destination are preserved. Long titles wrap without overlap at 320,390,768,1024,1440; no hard-coded title splitting, manual per-post alias or schema change.
- AC2: Cover, heading and CTA navigate to the same public article. Modified click/new-tab behavior remains native; cover has a meaningful accessible name and visible focus.
- AC3: Signature remains visually distinct from PostCard. Desktop image and heading align at the top; long title uses an existing smaller heading recipe if needed. Standalone Read the story tap area is at least 44px high.

## Source evidence and files
Read-only source baseline: `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion` at `3de68ee1b3038279932e33d588bd00463878b193`.
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/SignatureStory.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/components/HeroArchivePreview.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/discovery.test.ts`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/presentation.test.ts`

## Risks / decisions
SignatureStory is shared: review every call site before changing default typography; scope a prop to Home if consumers need the old presentation.
Base branch and deploy relationship must be refreshed at G1; source baseline is not proof of production commit.

## Definition of done
Every AC mapped to passing evidence in plan.md; relevant default consumers unchanged; no open unreported regression.

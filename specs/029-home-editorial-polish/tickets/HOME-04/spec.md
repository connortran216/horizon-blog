# HOME-04: Scannable Home cards and quiet interaction

Project: Horizon Blog
Service: frontend
Bundle: B2
Dependencies: HOME-03
Source: user Home UI/UX review and planning request, 2026-11-17/18, this chat.
Status: planned; human approval not recorded.

## Goal
Scannable Home cards and quiet interaction while preserving Horizon's editorial identity.

## Constraints and non-goals
Frontend only; existing React/Chakra/Framer Motion and semantic tokens. No API/auth/data schema, dependency, router, article content, global redesign, commit or deploy changes. Preserve unrelated work.

## Acceptance criteria
- AC1: On Home, card titles start directly after the cover/SignalLine without variable-height tag rows above; show at most one topic chip below the title, retaining original article tags in data and reader.
- AC2: Existing non-Home PostCard consumers retain their default composition. Image contain behavior, metadata, Series part links and full-card navigation are preserved.
- AC3: Hover/focus uses existing SignalLine/Surface behavior without a second animation layer; reduced motion remains supported.

## Source evidence and files
Read-only source baseline: `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion` at `3de68ee1b3038279932e33d588bd00463878b193`.
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/PostCard.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/components/StoryCard.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/components/StoryCard.test.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/discovery.test.ts`

## Risks / decisions
A compact presentation is opt-in to avoid silently redesigning Blog, related posts and author archives.
Base branch and deploy relationship must be refreshed at G1; source baseline is not proof of production commit.

## Definition of done
Every AC mapped to passing evidence in plan.md; relevant default consumers unchanged; no open unreported regression.

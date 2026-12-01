# HOME-05: Series controls outside card text

Project: Horizon Blog
Service: frontend
Bundle: B3
Dependencies: HOME-04
Source: user Home UI/UX review and planning request, 2026-11-17/18, this chat.
Status: planned; human approval not recorded.

## Goal
Series controls outside card text while preserving Horizon's editorial identity.

## Constraints and non-goals
Frontend only; existing React/Chakra/Framer Motion and semantic tokens. No API/auth/data schema, dependency, router, article content, global redesign, commit or deploy changes. Preserve unrelated work.

## Acceptance criteria
- AC1: Home rail previous/next buttons sit in a row above the rail and never overlap card text; existing other rail consumers keep overlay controls.
- AC2: Pointer, swipe, drag and keyboard paging keep current behavior. Drag release does not open a card. Start/end disabled states and polite range announcement remain accurate.
- AC3: Controls have accessible names and at least 44x44px touch areas; no page-level horizontal overflow at 320/390. Empty/loading/error/retry behavior is unchanged.

## Source evidence and files
Read-only source baseline: `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion` at `3de68ee1b3038279932e33d588bd00463878b193`.
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/series/SeriesRail.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/series/components/SeriesShelf.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/series/series.render.test.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/series/rail.test.ts`

## Risks / decisions
Using an above-rail row instead of embedding buttons in the external heading keeps control ownership inside SeriesRail.
Base branch and deploy relationship must be refreshed at G1; source baseline is not proof of production commit.

## Definition of done
Every AC mapped to passing evidence in plan.md; relevant default consumers unchanged; no open unreported regression.

# HOME-02: Early CTA without waiting for headline

Project: Horizon Blog
Service: frontend
Bundle: B1
Dependencies: HOME-01
Source: user Home UI/UX review and planning request, 2026-11-17/18, this chat.
Status: planned; human approval not recorded.

## Goal
Early CTA without waiting for headline while preserving Horizon's editorial identity.

## Constraints and non-goals
Frontend only; existing React/Chakra/Framer Motion and semantic tokens. No API/auth/data schema, dependency, router, article content, global redesign, commit or deploy changes. Preserve unrelated work.

## Acceptance criteria
- AC1: CTA is interactive and visibly revealed within 400ms of Home mounting in normal motion, independent of headline word count; it has no stagger wait under reduced motion.
- AC2: SynapseField and Typeset still render; no global timing-token change and no replay when the user scrolls back.
- AC3: Guest, authenticated non-writer and writer destinations remain unchanged.

## Source evidence and files
Read-only source baseline: `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion` at `3de68ee1b3038279932e33d588bd00463878b193`.
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.test.tsx`

## Risks / decisions
The 400ms target is a proposed acceptance budget from component mount, not a network page-load promise.
Base branch and deploy relationship must be refreshed at G1; source baseline is not proof of production commit.

## Definition of done
Every AC mapped to passing evidence in plan.md; relevant default consumers unchanged; no open unreported regression.

# HOME-01: Hero copy and small-screen hierarchy

Project: Horizon Blog
Service: frontend
Bundle: B1
Dependencies: G1 baseline verification
Source: user Home UI/UX review and planning request, 2026-11-17/18, this chat.
Status: planned; human approval not recorded.

## Goal
Hero copy and small-screen hierarchy while preserving Horizon's editorial identity.

## Constraints and non-goals
Frontend only; existing React/Chakra/Framer Motion and semantic tokens. No API/auth/data schema, dependency, router, article content, global redesign, commit or deploy changes. Preserve unrelated work.

## Acceptance criteria
- AC1: At 320x640 and 390x844, the complete primary CTA is visible without scrolling at default text size after settling; at 200% zoom all content remains reachable without horizontal overflow.
- AC2: Keep the serif heading, blue actions, SynapseField identity and existing auth-dependent destinations. Hero has one concise headline, one supporting paragraph and no repeated sign-off.
- AC3: Proposed copy: Software, systems, and working together. Supporting copy: Notes on backend engineering, architecture, and the conversations that make software work. Treat wording as a reviewable proposal, not previously approved copy.

## Source evidence and files
Read-only source baseline: `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion` at `3de68ee1b3038279932e33d588bd00463878b193`.
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/design-system/pages/home.md`

## Risks / decisions
Changing copy is editorial, not a backend contract. Screenshot comparisons, not string-only tests, establish visual improvement.
Base branch and deploy relationship must be refreshed at G1; source baseline is not proof of production commit.

## Definition of done
Every AC mapped to passing evidence in plan.md; relevant default consumers unchanged; no open unreported regression.

# HOME-06: Motion and visual integration evidence

Project: Horizon Blog
Service: frontend
Bundle: B3
Dependencies: HOME-05
Source: user Home UI/UX review and planning request, 2026-11-17/18, this chat.
Status: planned; human approval not recorded.

## Goal
Motion and visual integration evidence while preserving Horizon's editorial identity.

## Constraints and non-goals
Frontend only; existing React/Chakra/Framer Motion and semantic tokens. No API/auth/data schema, dependency, router, article content, global redesign, commit or deploy changes. Preserve unrelated work.

## Acceptance criteria
- AC1: Capture 320x640,390x844,768x1024,1024x768,1440x900 in actual light and dark UI mode and normal/reduced motion; check menu, keyboard, hover, touch, CTA and cover navigation.
- AC2: Verify loading/empty/error/retry and missing/broken media; no content stays hidden under reduced motion. Existing transitions remain functional with browser View Transition API unavailable.
- AC3: All changed-behavior tests, lint, types, design-system coverage and one final build pass, or exact pre-existing/environment failures are reported. No production delivery is implied.
- AC4: Record before/after and distinguish real failures from taste template rules. No new canvas, shader, loop or global timing change is required.

## Source evidence and files
Read-only source baseline: `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion` at `3de68ee1b3038279932e33d588bd00463878b193`.
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/features/home/pages/HomePage.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/motion/useMotionPolicy.ts`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/motion/PointerLight.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/motion/SignalLine.tsx`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/src/design-system/patterns/posts/useCoverTransitionNavigate.ts`
- `/Users/trantuancanh/Personal/work/horizon-blog/worktrees/icon-motion/design-system/pages/home.md`

## Risks / decisions
The previous audit quick checker reported 78 FAIL/32 WARN; full-screen section, no-carousel and no-reveal rules are not product acceptance gates. Dark mode and performance were not validated then.
Base branch and deploy relationship must be refreshed at G1; source baseline is not proof of production commit.

## Definition of done
Every AC mapped to passing evidence in plan.md; relevant default consumers unchanged; no open unreported regression.

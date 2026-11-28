# Spec: E0-FE-03 — "Write" for everyone and the `/write` page

## Metadata
- Epic / Bundle: E0 / B0-FE-2 `write-entry`
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations, built on the roadmap decisions the owner confirmed on 2026-11-27.
- Ambiguity: not scored
- Status: pending approval

## Goal
Anyone can find where to start writing. The navbar shows "Write" to every visitor; a signed-out visitor lands on a public page that explains why to write on Horizon and leads to sign-up.

## Decisions
- Navbar: "Write" is visible to everyone. Signed in → `/blog-editor` (current behaviour, including the "Publish" swap on the editor page). Signed out → `/write`. The entry appears in the mobile menu too.
- `/write` is a public route, reachable signed in or out. Signed out: primary action "Create an account" → `/register`, secondary "Sign in" → `/login`; after either, the user lands in the editor. Signed in: primary action "Start writing" → `/blog-editor`.
- Page content, in this order: (1) writing itself — the editor and series for long-form work; (2) knowing your readers — analytics; (3) writing with your own AI agent — the Writer MCP. Plus one line stating that Horizon asks AI training crawlers not to collect posts, worded as a request signal, not a technical guarantee.
- UI language is English, like the rest of the interface.
- Built from design-system primitives and the Dawn motion language; no new visual system. Proposed copy and layout are shown to the owner in the preview before the ticket is considered done.
- SEO gateway: `/write` gets title, description, canonical and a sitemap entry.

## Constraints
- Depends on E0-BE-01 only at release time: "Write" must not lead a new account to a "not available" panel. The two ship together.
- The navbar today shows "Write" only with `content:manage:own` (`src/app/layouts/Navbar.tsx`, `nav-links.ts`); permission checks on `/blog-editor` itself stay.
- Hero copy on Home is not changed by this ticket (029 preserves it); adding a "Write" action to the hero is out of scope here.
- Repo rules: load `docs/agent-guides/workflow.md` and the design-system guide; Yarn only.

## Non-Goals
- Onboarding after sign-up (E2).
- The "Connect AI agent" page (E3).
- End-of-post invitation to write (E2, with the author block).

## Acceptance Criteria
- [ ] AC1 — Signed out, "Write" is in the desktop navbar and the mobile menu and leads to `/write`.
- [ ] AC2 — Signed in with write permission, "Write" leads to `/blog-editor`; the editor-page "Publish" behaviour is unchanged.
- [ ] AC3 — `/write` renders the three sections in the decided order plus the AI-training line, with the correct primary action for signed-out and signed-in visitors.
- [ ] AC4 — From `/write`, completing sign-up or sign-in lands in the editor.
- [ ] AC5 — The SEO gateway serves title, description and canonical for `/write`, and the sitemap lists it.
- [ ] AC6 — Works at 320, 390, 768, 1024 and 1440 px, light and dark, normal and reduced motion.
- [ ] AC7 — The owner has reviewed copy and layout in the preview.
- [ ] AC8 — `yarn test`, `yarn lint`, `yarn format`, `yarn build` pass (plus `yarn test scripts/seo`).

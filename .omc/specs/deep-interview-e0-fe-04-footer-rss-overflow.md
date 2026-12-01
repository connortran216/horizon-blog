# Spec: E0-FE-04 — RSS link in the footer and unbreakable-string overflow

## Metadata
- Epic / Bundle: E0 / B0-FE-2 `write-entry`
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval

## Goal
Readers can find the feed, and long unbroken strings no longer push text out of components.

## Part 1 — RSS link
- The footer gains an RSS entry linking to `/feed.xml`, next to the existing GitHub and LinkedIn icons (`src/app/layouts/Footer.tsx`, `src/app/layouts/nav-links.ts`).
- It has an accessible name and uses an icon from the existing icon set.
- The feed already exists and is advertised with `<link rel="alternate">`; nothing changes in the gateway.

## Part 2 — Bug `horizon-blog-02f`
- Beads issue: "37 components lose text to an unbreakable string". Known examples: long URLs, long tag names, long words in titles and excerpts.
- Fix at the design-system level (text recipes and the affected patterns) so every listed component wraps or truncates as its design intends; do not patch pages one by one.
- The implementer reads the issue for the component list and uses it as the checklist. If the list cannot be recovered from Beads, derive it by rendering each gallery entry with a 120-character unbroken string.

## Constraints
- No copy change. No layout change for normal-length text.
- Truncating components keep truncating; wrapping components wrap. Do not turn one into the other.
- Gallery entries get a long-string case where one is missing.

## Non-Goals
- Language-specific line breaking.
- Feed content or per-language feeds (E1).

## Acceptance Criteria
- [ ] AC1 — The footer shows an RSS link to `/feed.xml` with an accessible name, on every page that has the footer.
- [ ] AC2 — For each component in the issue's list, a 120-character unbroken string stays inside its container at 320 px and at 1440 px.
- [ ] AC3 — Normal-length text renders exactly as before (existing render tests unchanged).
- [ ] AC4 — `yarn test`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

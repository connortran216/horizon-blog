# Spec: E1-FE-03 — Topic row on Home and `/blog`

## Metadata
- Epic / Bundle: E1 / B1-FE-2 `topic-pages` (wave 2), after E1-FE-02 in the same branch
- Type: brownfield
- Base: `epic-horizon-e1` (E0 merged, including B0-FE-4 `home-trending`) plus E1-FE-02
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E1-BE-04 `GET /topics`

## Goal
Readers find a way in by subject. Home and `/blog` show a row of the topics that have at least one blog, each leading to its topic page. Topics with no blogs and hidden topics never appear. The `/blog` tag chips keep filtering in place and are called tags again.

## Decisions
- One feature component, `TopicRow`, and one hook, `usePublicTopics`, used on both pages. Data from `GET /topics` (visible topics only, each with `post_count`, ordered busiest first, E1-BE-04 D1-D2); the row drops every topic with `post_count < 1` and keeps the server's order.
- Each topic is a link chip (`Chip` with `href`, the link variant from E0-FE-06, `src/design-system/components/status/Chip.tsx:16-20,27`) to `/topics/{slug}` built with `toPublicTopicPath` (E1-FE-02). The count sits inside the chip in muted text. No new pattern.
- On `/blog` the row is navigation, not a filter. Topic filtering in place belongs to E1-FE-05, which needs E1-BE-06 for search results; links here need only E1-BE-04 and do not change what the list shows.
- Placement:
  - Home: directly after the Signature story and before "Most read" (`worktrees/b0-fe-4/src/features/home/pages/HomePage.tsx:265-292`). This code has no tag row on Home to replace (the same file, `:242-336`), although the roadmap speaks of replacing one (`ROADMAP.md:117`); the row is added, nothing is removed.
  - `/blog`: between the archive hero and the filter bar (`src/features/blog/pages/BlogPage.tsx:69-71`).
- The row loads itself and renders nothing while loading, on failure, or when no topic has a blog, like the "Most read" block (`worktrees/b0-fe-4/src/features/home/components/MostReadSection.tsx:29-32`). Nothing else on either page waits for it.
- Wording: the existing tag controls call tags "Topics". Since a real "Topics" row now sits on the same page, every user-facing tag string says "tag": `FilterBar.tsx:167,170-171,181` ("Topics", "load the topic list", "the topic list"), `discovery.logic.ts:109,172`, `content.logic.ts:393`, `useBlogArchive.ts:126`, `BlogFilterToolbar.tsx:67`, `BlogArchiveHero.tsx:48`. Behaviour of the chips is unchanged.
- Motion: the row enters with the design system's `Reveal` and staggers its chips with `Stagger`; under reduced motion it simply appears (`useMotionPolicy`).

## Constraints
- No backend change. Only `GET /topics`.
- Release: same as E1-FE-02 (B1-BE-1 and B1-BE-2 deployed first). Before E1-BE-04 is live the row fails quietly and renders nothing, so this ticket alone cannot break a page.
- Uses `toPublicTopicPath` from E1-FE-02; never builds `/topics/` by hand (E1-FE-02 guard test).
- Design system: `Chip`, `Eyebrow`, `Heading`, `Stack`, `Reveal`, `Stagger`; the new feature file gets a ledger row.

## Non-Goals
- Filtering `/blog` by topic (E1-FE-05).
- Personalised topic order (E2).
- A topic index page.

## States
| State | Home and `/blog` |
|---|---|
| Loading | Nothing rendered (no placeholder, no heading) |
| Failed (network, 5xx, 429) | Nothing rendered; logged once with `console.error` |
| No topic has a blog | Nothing rendered |
| Ready | Eyebrow + list of link chips with counts |
| Topic with 0 blogs | Omitted |
| Hidden topic | Never returned by the API; never rendered |
| Many topics (10+) | Chips wrap onto more lines; no horizontal scroll |

## Proposed Copy
- Eyebrow (both pages): "Topics"
- Home heading (h2, visible): "Browse by topic"; `/blog`: no heading, the eyebrow labels the row (`aria-label="Browse by topic"` on the list)
- Chip: "{name}" followed by "{n}" in muted text; accessible name "{name}, {n} blog(s)"
- Renamed tag strings: "Tags" (eyebrow above the `/blog` chips); "load the tag list"; "the tag list" (skeleton label); "Remove the {tag} tag filter"; "Try a broader phrase, or clear the tag filters."; "{n} more tag(s)"; "The tag list could not load right now."; search placeholder "Search blogs and tags"; archive hero sentence (today "Browse the latest blogs, search by topic, and open the writing that deserves your full attention.", `BlogArchiveHero.tsx:47-50`) becomes "Browse the latest blogs, search by keyword or tag, and open the writing that deserves your full attention."

## Accessibility and Responsive
- The row is a `ul` of links labelled "Browse by topic" (a `section` with that heading on Home, `aria-label` on `/blog`); it is not a `nav` landmark, so the site navigation stays the only one.
- Each chip is a real anchor (modified click and Enter native); counts are part of the accessible name, not a separate stop.
- The chips keep the 44 px touch floor of `Chip`.
- A human checks by eye: 320, 768, 1024, 1440 px in light and dark; ten topics wrap cleanly at 320 px; the row does not shift the Signature on Home when it appears late (it appears below it); reduced motion.

## Acceptance Criteria
- [ ] AC1 — Home and `/blog` show the visible topics with `post_count >= 1`, in the API order, each linking to `/topics/{slug}` with its count.
- [ ] AC2 — A topic with 0 blogs is never shown; an empty list, a failure or a pending request renders nothing and does not block the rest of the page.
- [ ] AC3 — The row sits after the Signature on Home and between the hero and the filter bar on `/blog`.
- [ ] AC4 — `/blog` tag chips still toggle the filter in place, and every user-facing tag string says "tag" instead of "topic".
- [ ] AC5 — Works at 320-1440 px, light and dark, reduced motion (owner by eye).
- [ ] AC6 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

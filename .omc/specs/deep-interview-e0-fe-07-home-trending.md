# Spec: E0-FE-07 — "Most read" block on Home

## Metadata
- Epic / Bundle: E0 / B0-FE-4 `home-trending` (wave 1)
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Depends on: E0-BE-02 (endpoint), E0-FE-01 (Home order)
- Status: pending approval

## Goal
Home shows what readers are actually reading this week, between the Signature post and the recent posts.

## Decisions
- Position: after the Signature post, before the recent-posts list.
- Data: the E0-BE-02 endpoint, 6 posts.
- The block renders only when the endpoint answers with the most-read source. When the source is latest, or the request fails or is slow, the block is absent; no error message, no retry control, no placeholder heading.
- No reserved space while loading: the block is below the first screen, and an absent block must not leave a gap.
- Presentation: the existing post card pattern in its compact Home form from 029, with a rank shown as position only. No view counts.
- A post already shown as Signature may also appear here; no de-duplication against other sections.
- Heading copy in English, proposed in the preview for the owner to confirm.

## Constraints
- Built from existing design-system patterns and Dawn motion; no new card.
- Must not delay first render of Home: the request runs alongside the others and is not awaited by the rest of the page.
- Language priority will reorder this block in E1; the component takes its posts as given so ordering stays a backend concern.

## Non-Goals
- Sorting `/blog` by most read (E1).
- Tabs on the post list (E2).
- Showing counts or trends.

## Acceptance Criteria
- [ ] AC1 — With a most-read response, the block shows up to 6 posts in the returned order, between Signature and recent posts.
- [ ] AC2 — With a latest-source response, a failed request, or an empty list, the block is absent and the page has no gap.
- [ ] AC3 — No view count appears anywhere in the block.
- [ ] AC4 — Home's other sections render without waiting for this request.
- [ ] AC5 — Works at 320 to 1440 px, light and dark, normal and reduced motion.
- [ ] AC6 — The owner has confirmed the heading copy in the preview.
- [ ] AC7 — `yarn test`, `yarn lint`, `yarn format`, `yarn build` pass.

# Spec: E0-FE-09 — Author page loads summaries, not full posts

## Metadata
- Epic / Bundle: E0 / B0-FE-3a `author-page` (wave 1)
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations. Scope confirmed by the owner in the E0-BE-04 interview.
- Ambiguity: not scored
- Depends on: nothing on the backend (the `user_id` filter is live); merges after B0-FE-3 (same page)
- Status: pending approval

## Goal
The public author page shows clean excerpts and loads a fraction of the data it loads today.

## Why
The page calls `GET /users/:id/posts`, which returns full post bodies (about 1 MB for 59 posts on production), and builds excerpts in the browser (`src/features/authors/authorArchive.presentation.ts:4-30`). That client-side excerpt is where "Table of Contents ..." leaks in.

## Decisions
- The author page lists posts from `GET /posts/summaries?user_id=`. The filter already exists on production; E0-BE-04 only adds tests and documentation, so this ticket does not wait for a backend deploy.
- Excerpts come from the API; the client-side excerpt derivation for this page is removed.
- The list is paginated with the same pagination pattern as `/blog`, instead of loading every post at once. The published-post count comes from the response total.
- Everything else on the page (masthead, bio, layout from spec 028) is unchanged.
- The SEO gateway's author page uses the same source if it currently reads full posts; otherwise it is left alone.

## Constraints
- Author identity in the URL follows E0-FE-05; this ticket does not change routing.
- The signed-in profile workspace (`/profile/:username`) keeps its own data source; it needs drafts and scheduled posts that summaries do not carry.
- No visual redesign.

## Non-Goals
- Follow button, follower count, series on the author page (E2, spec 025 PR 2).
- Removing `GET /users/:id/posts` usage elsewhere.

## Acceptance Criteria
- [ ] AC1 — The author page requests summaries with the author filter and no longer requests full post records.
- [ ] AC2 — Excerpts shown equal the API excerpt; no table-of-contents text appears.
- [ ] AC3 — Pagination works and the published count matches the API total.
- [ ] AC4 — Loading, empty and error states behave as before.
- [ ] AC5 — The page renders identically for an author with few posts (visual parity with spec 028).
- [ ] AC6 — `yarn test`, `yarn test scripts/seo` if the gateway changed, `yarn lint`, `yarn format`, `yarn build` pass.

# Plan: E2-FE-04 — Follower count on the analytics page

Spec: `.omc/specs/deep-interview-e2-fe-04-analytics-followers.md`. Bundle B2-FE-2 `follow-ui` (wave 1), last in the bundle. Contract: E2-BE-06 API Contract. Line numbers are on `epic-horizon-e2` @ `4801343`.

## Requirements Summary
- Map `followers {total, new_in_range}` from the overview when valid.
- Two items in the overview header summary; nothing elsewhere.

## Acceptance Criteria
1. AC1 — Mapping and validation.
2. AC2 — Summary items and plurals, overview only.
3. AC3 — Older backend unchanged.
4. AC4 — Layout (owner by eye).
5. AC5 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. Types and mapping (AC1, AC3). `src/features/author-analytics/author-analytics.repository.ts:46-54` `AuthorAnalyticsApiOverviewData` + `followers?: { total: number; new_in_range: number }`; `src/features/author-analytics/author-analytics.types.ts:55-63` `AnalyticsOverview` + `followers?: { total: number; newInRange: number }`; `src/features/author-analytics/author-analytics.service.ts:34-50` maps through a new pure `mapFollowers(raw)` in `author-analytics.format.ts` (both non-negative safe integers, `newInRange <= total`, else `undefined`). Fixtures `author-analytics.fixtures.ts:10` gain a `followers` value. Tests `author-analytics.service.test.ts`: `maps followers from the overview`, `drops followers when absent`, `drops negative, fractional or inconsistent follower values`.
- [ ] 2. Summary (AC2, AC4). `src/features/author-analytics/components/AnalyticsReportSummary.tsx:11-43`: optional `followers` prop; appends `"{n} followers"` / `"1 follower"` and `"{n} followed in this range"` using `pluralise` (`src/design-system/patterns/posts/content.logic.ts:256`) and `formatAnalyticsInteger`. `src/features/author-analytics/pages/AnalyticsOverviewPage.tsx:89-92` passes `overview.data.followers`; `BlogAnalyticsPage` unchanged. Tests `src/features/author-analytics/components/AnalyticsReportSummary.test.tsx` (new, static markup): `appends followers and new followers`, `uses the singular for one follower`, `renders today's four items when followers are absent`; `src/features/author-analytics/pages/AnalyticsOverviewPage.followers.test.tsx` (new, static markup with the hook mocked) `shows followers in the header summary once loaded`.
- [ ] 3. Ledger and docs (AC5). Update the `AnalyticsReportSummary.tsx` ledger row; regenerate `coverage-report.md`; `design-system/pages/analytics.md` lists the follower items and the "current followers" meaning.

## Files Touched
src/features/author-analytics/author-analytics.repository.ts; src/features/author-analytics/author-analytics.types.ts; src/features/author-analytics/author-analytics.service.ts; src/features/author-analytics/author-analytics.format.ts; src/features/author-analytics/author-analytics.fixtures.ts; src/features/author-analytics/author-analytics.service.test.ts; src/features/author-analytics/components/AnalyticsReportSummary.tsx; src/features/author-analytics/components/AnalyticsReportSummary.test.tsx (new); src/features/author-analytics/pages/AnalyticsOverviewPage.tsx; src/features/author-analytics/pages/AnalyticsOverviewPage.followers.test.tsx (new); design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/analytics.md

## Patterns to Follow
- Summary items and formatting: `AnalyticsReportSummary.tsx:18-29`, `author-analytics.format.ts`.
- Service mapping: `author-analytics.service.ts:34-50,141`.

## Risks
- **Meaning of "new":** current followers who followed in the range; unfollows are invisible (E2-BE-06 D3). The label says "followed in this range", not "gained".
- **Analytics off:** the page shows its 503 state and no followers (E2-BE-06 OQ1).
- Shared files with other E2 FE tickets and merge order: none in `src/features/author-analytics`; only the ledger, coverage report and `domain.md`/pages docs, shared with every bundle. Last in B2-FE-2, after E2-FE-03.

## Verification
`yarn test src/features/author-analytics` ; `yarn test scripts/seo` (bundle gate; no gateway change) ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E2-BE-06: `/analytics` with 0, 1 and several followers, a range that excludes all follows, a writer without posts; 320 and 1440 px; light and dark.

## ADR
- Decision: two items in the existing header summary.
- Drivers: one number pair, no new section; honest wording.
- Alternatives: a `Metric` card (more weight than the data warrants); a separate followers section (empty most of the time).
- Why chosen: smallest change, visible next to views.
- Consequences: the summary takes an optional prop.
- Follow-ups: a trend when the backend stores follow history.

## Open Questions
- Show followers when analytics is disabled? That needs a standalone endpoint (E2-BE-06 OQ1). Recommendation: no in E2.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on every open question; these override anything above that conflicts.
- Schema S2 exactly as approved (migrations 000025, 000026, 000027); no other schema change in E2.
- Every open question in this plan takes the recommendation written in it.
- Signed-in readers: the language-order control moves into the account menu; guests keep it in the header. The bell shows from 681 px; below that the mobile-menu button carries an unread dot and the menu lists Notifications.
- The Follow button is allowed in the post header next to the author (the reader opening-metadata rule is relaxed for this one author action) and also appears in the end-of-post author block.
- Accepted gaps: a reader who followed after the first publish, or anyone after the 90-day purge, can be notified again on republish; feeds order by created_at like E1.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

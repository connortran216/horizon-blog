# Spec: E2-FE-04 — Follower count on the analytics page

## Metadata
- Epic / Bundle: E2 / B2-FE-2 `follow-ui` (wave 1), after E2-FE-02 and E2-FE-03 in the same bundle
- Type: brownfield
- Base: `epic-horizon-e2` @ `4801343` plus E2-FE-02/03
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E2-BE-06 (`GET /users/me/analytics/overview` gains `followers: {total, new_in_range}`; `new_in_range` counts current followers who followed inside the inclusive UTC range; 503 when analytics is disabled, unchanged)

## Goal
An author sees on `/analytics` how many people follow them and how many of those started following in the selected range.

## Decisions
- `AuthorAnalyticsApiOverviewData` (`src/features/author-analytics/author-analytics.repository.ts:46-54`) gains `followers?: { total: number; new_in_range: number }`; `AnalyticsOverview` (`src/features/author-analytics/author-analytics.types.ts:55-63`) gains `followers?: { total: number; newInRange: number }`. The service mapping (`src/features/author-analytics/author-analytics.service.ts:34-50`) keeps it only when both values are non-negative integers; otherwise `undefined` (older backend or malformed: nothing shown).
- Shown in the page header's range summary (`src/features/author-analytics/components/AnalyticsReportSummary.tsx:22-43`, rendered at `src/features/author-analytics/pages/AnalyticsOverviewPage.tsx:89-92`) as two more items: "{total} followers" and "{newInRange} followed in this range". The label avoids "gained": unfollows are not stored (E2-BE-06 D3). `AnalyticsReportSummary` gets an optional `followers` prop; the per-blog page (`BlogAnalyticsPage`) passes nothing, so it is unchanged.
- A writer with no published posts still gets the numbers (E2-BE-06 D4).
- When analytics is disabled the page already shows its error/permission state for the 503 (`AnalyticsOverviewPage.tsx:77,100-106`); followers are not shown there (E2-BE-06 Open Question 1; the public profile shows the total).
- Range changes refetch the overview as today; nothing new is requested.

## Constraints
- No backend change. Release with B2-FE-2, after B2-BE-2 (which carries E2-BE-06) is deployed; an older backend omits the key and the page looks as today.
- Design system: existing `Text` list in the summary; no new component. Ledger row of the changed file updated.
- Interface copy in English.

## Non-Goals
- Follower trends, unfollow counts, follower lists, a separate followers endpoint.

## States
| State | Behaviour |
|---|---|
| Loading / error / denied | Unchanged; no follower items |
| Loaded with `followers` | Two items appended to the summary |
| Loaded without `followers` | Summary as today |
| `total` 0 | "0 followers" and "0 followed in this range" |
| Analytics disabled (503) | Unchanged error state |

## Proposed Copy
- "{n} followers" (singular "1 follower"); "{n} followed in this range" (same for 1).
- The summary list keeps its accessible name "Range summary".

## Accessibility and Responsive
- Same list semantics as the existing items (`ul` with `li`, decorative dots `aria-hidden`).
- Wraps like the existing summary; a human checks 320 and 1440 px, light and dark.

## Acceptance Criteria
- [ ] AC1 — The overview maps `followers` when valid and drops it otherwise.
- [ ] AC2 — The header summary shows both numbers with correct singular/plural, only on the overview page.
- [ ] AC3 — Older backend or invalid values: the page renders exactly as before.
- [ ] AC4 — 320-1440 px, light/dark (owner by eye).
- [ ] AC5 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

# Plan: E0-FE-04 — RSS link in the footer and unbreakable-string overflow

## Requirements Summary
- Footer gains an RSS link to `/feed.xml` beside GitHub/LinkedIn, with an accessible name and an icon from the existing `react-icons/fi` set; gateway unchanged.
- Bug `horizon-blog-02f`: a 120-char unbroken string must stay inside every affected component at 320 and 1440 px.
- Fix at design-system level (recipes/patterns), not page by page; truncating components keep truncating, wrapping ones keep wrapping.
- No copy change, no layout change for normal-length text; gallery entries get a long-string case where missing.

## Acceptance Criteria
1. AC1 — The footer shows an RSS link to `/feed.xml` with an accessible name, on every page that has the footer.
2. AC2 — For each component in the issue's list, a 120-character unbroken string stays inside its container at 320 px and at 1440 px.
3. AC3 — Normal-length text renders exactly as before (existing render tests unchanged).
4. AC4 — `yarn test`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

## State of `horizon-blog-02f` (grounding)
- The issue is `.beads/issues.jsonl:65`. It holds no component list: "37" was a box count from a 56-char probe at 375 px. Its own notes correct this to 6 root causes counted repeatedly: Chip x14, StatusBadge x6, AuthorIdentity initials x6, DataTable thead x1, DiagramFrame header x2, ResponsiveImage retry x1.
- Wave 3 already fixed them:
  - `587128b` Chip/StatusBadge ellipsis
  - `8fcb810` minW on the PreviewCard tag li and ManageSeriesItem
  - `6cffe7d` DiagramFrame header wraps
  - `145dd6a` RetryAction label
- `1b6f21f` closed the issue. `1e7ff99` reopened it by accident when it wrote back an older jsonl.
- The recipe-level guard exists: `src/theme/horizon.ts:230-235` sets `'*': { overflowWrap: 'anywhere' }` with a `pre` exception. It is tested in `src/theme/horizon.test.ts:65,74`.
- The probe never retested user-authored surfaces (post/Series titles, author names, tags, comments) and never ran at 120 chars or at 320/1440.
- So the checklist is derived, per the spec's fallback. It is the gallery-wide probe result plus the seed list below.

### Derived checklist (seed; the step 2 probe adds anything it finds)
- [x] Chip `src/design-system/components/status/Chip.tsx:58,97` (truncates)
- [x] StatusBadge `.../status/StatusBadge.tsx:58,92` (truncates)
- [x] AuthorIdentity `src/design-system/patterns/posts/AuthorIdentity.tsx:57,93` (name wraps; initials data-bounded `content.logic.ts:138`)
- [x] DataTable `src/design-system/patterns/data/DataTable.tsx:129-133` (thead visually hidden; cells wrap)
- [x] DiagramFrame header (wraps, `6cffe7d`)
- [x] ResponsiveImage / RetryAction (wraps)
- [x] PostCard `.../patterns/posts/PostCard.tsx:177` (lineClamp)
- [x] PostRow `.../PostRow.tsx:92` (lineClamp)
- [x] FeaturedStory `.../FeaturedStory.tsx:101` (lineClamp)
- [x] SignatureStory `.../SignatureStory.tsx:128` (lineClamp)
- [x] SeriesCard `.../series/SeriesCard.tsx:88` (lineClamp)
- [x] SeriesSpine `.../series/SeriesSpine.tsx:257` (lineClamp)
- [x] PartList `.../series/PartList.tsx:204` (lineClamp)
- [x] PreviewCard `.../editor/PreviewCard.tsx:100,111` (lineClamp + tag li)
- [x] MediaPlaceholder `src/design-system/components/media/MediaPlaceholder.tsx:62` (noOfLines)
- [x] Metric `.../patterns/data/Metric.tsx:70` (label lacks minW)
- [x] CodeBlock header `.../reader/CodeBlock.tsx:168-176` (label + nowrap button)
- [x] CVEntry `.../account/CVEntry.tsx:88-92` (period nowrap, `src/index.css:238`)
- [x] SeriesContext `.../series/SeriesContext.tsx:52`
- [x] RailOverlayControls `.../series/RailOverlayControls.tsx:111`
- [x] EditorToolbar `.../editor/EditorToolbar.tsx:93`
- [x] WorkspaceShell `.../editor/WorkspaceShell.tsx:111`
- [x] ProfileHeader, CommentThread, Prose, ActionLink (have local `overflowWrap`; confirm only)
- [x] Feature surfaces with user text:
  - `AnalyticsReportSection.tsx:38` and `BlogPerformanceReport.tsx:87` (nowrap)
  - `LinkPerformanceTable.tsx:45,48` (clamp)
  - `CommentItem.tsx:92`
  - tag chips on the reader

## Implementation Steps
- [x] 1. RSS link (AC1). In `src/app/layouts/nav-links.ts:22-28`, append `{ name: 'RSS feed', href: '/feed.xml' }` to `SOCIAL_LINKS`, and update the doc comment so it covers "where the footer's icons go".
  - In `src/app/layouts/Footer.tsx:29,35`, import `FiRss` from `react-icons/fi` and add `'RSS feed': FiRss` to `icons`.
  - It renders through the existing `ActionLink href` (`:85-99`). That is a document load, which is right for XML. Do not use `to`.
  - Tests in `src/app/layouts/shell.test.tsx`:
    - `it('gives every social icon a real destination')` (`:47`) now covers the feed automatically.
    - Add `it('links the RSS feed by name')`, asserting `href="/feed.xml"` and `aria-label="RSS feed"`.
  - "Every page with the footer" holds structurally: Footer is rendered once in `src/app/layouts/AppLayout.tsx`. No per-route work.
- [x] 2. Unbreakable gallery mode (AC2, gallery long-string case).
  - `src/design-system/gallery/content.ts:40`: add `unbreakableCopy`, a 120-char token built from three parts:
    - a URL-like run with no spaces
    - a long tag
    - a long word
  - `content.ts:77-129`: route `content === 'unbreakable'` through the `select*` helpers, the same way `'long'` is routed.
  - Add `'unbreakable'` to `GalleryApp.tsx:46` `CONTENTS` and to `types.ts` `ContentChoice`.
  - `GalleryContext.tsx:58`: `copy()` returns the token when the mode is unbreakable. Signature unchanged: `copy(normal, long)`.
  - Entries that do not call `copy()` are most of them (9 of 14 entry files have zero calls). Step 3's DOM-replacement probe covers them. Add an explicit unbreakable state in `registry.ts` only for checklist components whose entry has no long state.
  - Test: `src/design-system/gallery/content.test.ts`, `it('serves a 120-character unbroken token in unbreakable mode')`. Assert the length is 120, there is no whitespace, and `selectPost('unbreakable', ...)` carries it into the title and tags.
- [x] 3. Measure first (AC2).
  - Add `scripts/design-system/overflow-probe.js`, a browser snippet ported from the 02f method.
  - It replaces the text of h1-h6/a/p/span/li/td with the 120-char token.
  - It reports elements where `scrollWidth > clientWidth + 1` and the element or an ancestor clips.
  - It excludes `pre`, nowrap+ellipsis, line-clamp, the visually-hidden clip pattern and data-bounded initials. Each exclusion is listed in a header comment.
  - Run it on the built `/ui-kit.html` at 320 and 1440 in both gallery modes. Serve it with `yarn build && yarn preview` on localhost; the owner may run it instead. Paste the result into the checklist above.
- [x] 4. Fix what the probe finds, at pattern level (AC2, AC3). Allowed fixes:
  - `minW={0}` on the flex/grid child that sets the width
  - `flexWrap="wrap"` on space-between header rows (CodeBlock, Metric)
  - `minmax(0,1fr)` tracks via `Grid`
  - for components that already truncate: an ellipsis span with `title`, following `Chip.tsx:97`

  Do not change a truncating component to wrap, or the reverse. Do not change `Text`/`Heading` recipes (ADR). Each fixed component gets a render assertion in its existing `*.test.tsx` or `*.render.test.tsx`; if it has none, create one. CodeBlock has none today, so `CodeBlock.render.test.tsx` would be new. The assertion checks for the emitted `min-width:0` or `flex-wrap:wrap` rule. Use the class-scoped CSS check from `shell.test.tsx:110-125`. Example: `src/design-system/patterns/reader/CodeBlock.render.test.tsx`, `it('lets the header row wrap under an unbreakable language label')`.
- [x] 5. AC3 guard. Do not edit any existing assertion. Run `git diff --stat -- '*.test.ts*'` and `git diff -U0 -- '*.test.ts*' | grep '^-[^-]'`; both must show only additions. Re-run the probe in `normal` mode: zero new findings, with the step 3 baseline screenshot compared at 1440.
- [ ] 6. Close out. Tick the checklist in this plan. Note in the PR that 02f was closed in `1b6f21f` and reopened by the stale write in `1e7ff99`. Ask the owner before running `bd close horizon-blog-02f` (Beads state is the owner's).

## Files Touched
- src/app/layouts/nav-links.ts
- src/app/layouts/Footer.tsx
- src/app/layouts/shell.test.tsx
- src/design-system/gallery/content.ts
- src/design-system/gallery/content.test.ts (new)
- src/design-system/gallery/GalleryApp.tsx
- src/design-system/gallery/GalleryContext.tsx
- src/design-system/gallery/types.ts
- src/design-system/gallery/registry.ts (only if a checklist entry lacks a long state)
- scripts/design-system/overflow-probe.js (new)
- Pattern files the probe flags. Expected candidates:
  - src/design-system/patterns/reader/CodeBlock.tsx
  - src/design-system/patterns/data/Metric.tsx
  - src/design-system/patterns/account/CVEntry.tsx
  - plus their `*.render.test.tsx`

## Patterns to Follow
- Truncate with a title: `src/design-system/components/status/Chip.tsx:58,97`.
- Flex child shrink: DiagramFrame caption `minWidth={0}` (`6cffe7d`) and `ActionLink.tsx:206`.
- Grid track: `src/design-system/components/layout/Grid.tsx:26` (`minmax(0, 1fr)`).
- Gallery long-copy switch: `src/design-system/gallery/content.ts:77-81`, `GalleryContext.tsx:48-58`.
- CSS-in-markup assertion: `src/app/layouts/shell.test.tsx:110-125`. Render pattern: `src/design-system/components/typography/SectionLabel.test.tsx:8-17`.
- Footer icon link: `src/app/layouts/Footer.tsx:81-101`.

## Risks
- AC2 is layout and vitest has no layout engine (jsdom/SSR). Mitigation: browser probe (step 3) as the AC2 evidence. Unit tests pin the CSS that makes it hold.
- `flexWrap` on a header row changes its normal-length layout. Mitigation: apply only where the probe flags; compare normal-mode screenshots at 1440 (AC3).
- `yarn preview` may not route `/ui-kit.html` as expected. Mitigation: it is a Vite build entry (`vite.config.ts:21-26`), so check `dist/ui-kit.html` exists after the build. Bind to localhost only, never `--host`.
- `coverage:design-system` fails if a new exported component appears. Mitigation: no new export is planned; the probe is a script, not a component.
- Feed link 404 in the dev server (only the gateway serves `/feed.xml`). Mitigation: expected; verify against `yarn preview:meta` after the build.

## Verification
- `rtk yarn test src/app/layouts src/design-system`
- `rtk yarn test scripts/seo` (unchanged gateway; sanity)
- `rtk yarn test`
- `rtk yarn lint`
- `rtk yarn format`
- `rtk yarn coverage:design-system`
- `rtk yarn build`
- Manual: overflow probe at 320 and 1440 in normal and unbreakable modes. Zero findings outside the documented exclusions.

## ADR
- **Decision:** keep the global `overflow-wrap: anywhere` guard as the recipe-level fix. Do not change `Text`/`Heading` recipes. Fix the remaining cases per pattern, driven by a 120-char probe.
- **Drivers:**
  - The spec says to fix at design-system level.
  - The guard already exists and is tested.
  - The 02f notes show the remaining cases come from a width-setting descendant, not from text recipes.
- **Alternatives:**
  - `wordBreak: break-all` in recipes. Rejected: it breaks normal words mid-line, which violates AC3.
  - A global `min-width: 0`. Measured by `aun` as changing nothing.
  - Clamping all long text. Rejected: it turns wrapping components into truncating ones.
- **Why chosen:** smallest change that meets AC2 without touching normal-length rendering.
- **Consequences:**
  - Fixes land in pattern files.
  - The probe script becomes the regression tool.
  - The gallery gains a third content mode.

## Open Questions
- (none blocking) Confirm that the owner wants `horizon-blog-02f` closed after this ships, given it was closed once and reopened only by a stale tracker write.


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- `horizon-blog-02f` is already fixed; this ticket runs the 120-character probe, fixes only what it flags, and the issue is closed afterwards.


## Probe Result (2026-11-28)
`scripts/design-system/overflow-probe.js` on the built `/ui-kit.html`, 120-character token in every h1-h6/a/p/span/li/td leaf (about 1,720 leaves), gallery content `normal` and `unbreakable`, window 320 px (375 px frame) and 1440 px: 0 findings in all four runs. Control run with `overflow-wrap: normal` forced: 962 leaves overshoot at 320 px, so the probe can see the defect and the global `overflow-wrap: anywhere` guard holds it. No pattern was changed; no `fix(ds)` commit.

# Spec: E2-FE-06 — Latest / For you / Following tabs on Home and `/blog`

## Metadata
- Epic / Bundle: E2 / B2-FE-4 `feed-tabs` (wave 2, alone)
- Type: brownfield
- Base: `epic-horizon-e2` after B2-FE-1 and B2-FE-2 are merged
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E2-BE-05 (`GET /feed/for-you`, `GET /feed/following`; auth; `page`, `limit` 1-100, `language_priority` `both|en|vi`, omitted = saved account preference; response = summaries envelope `data, page, limit, total, language_priority` + `feed` + `personalized` (for you) / `has_follows` (following); no other filters)

## Goal
Signed-in readers switch the post list on Home and `/blog` between Latest (default, today's list), For you (their topics first) and Following (posts by writers they follow). Guests see today's Home and `/blog` unchanged. Empty or unpersonalised tabs say what to do next.

## Decisions
- **Who sees tabs:** only when auth `status === 'authenticated'`. Guests and the loading state see no tabs and today's list. A `feed` param in a guest's URL is removed with `replace` once auth has settled as a guest.
- **Tab state in the URL:** `?feed=for-you` / `?feed=following`; Latest = no param. Any other value (empty, garbage, `undefined`) is removed with `replace` before any request, the pattern of E1's invalid filters (`src/features/blog/useBlogArchive.ts:95-104`, `src/features/blog/blogArchiveQuery.logic.ts:20-50`). Switching tab clears `page`. The SEO gateway already treats any query on `/` and `/blog` as `noindex-follow` with canonical `/` and `/blog` (`scripts/seo/urls.mjs:198-218`); a test pins that for `feed`.
- **Tabs control:** Chakra `Tabs` dressed as `ProfilePostsSection` does, the repo's only tab precedent (`src/features/profile/components/ProfilePostsSection.tsx:5-17,153-158`): real `tablist`, arrow keys; index driven by the URL; one panel holding the list.
- **`/blog` with a personal tab:** the feeds take no `q`, `tags`, `topic`, `language` or `sort` (E2-BE-05 D6). Selecting For you / Following removes those params; a URL that carries `feed` with them keeps `feed` and drops them (replace). The filter toolbar (`src/features/blog/pages/BlogPage.tsx:107-136`) and the Series shelf (`:138-148`) are hidden on personal tabs; the topic row (links, not filters, `:104-105`) stays. The list is `BlogResultsList` (`src/features/blog/components/BlogResultsList.tsx:40-65`) with its pagination, page size 10 (`BlogPage.tsx:37`).
- **Home with a personal tab:** Home has no `BlogResultsList` and no pagination (Signature + "Keep reading" grid of 10, `src/features/home/pages/HomePage.tsx:65,282-391`). "Reuse" there means the same Signature + grid composition and the same divider placement (`HomePage.tsx:150-170`), filled from the chosen feed with `page=1&limit=10`; the "See all blogs" link (`:365-373`) points to `/blog?feed=<tab>`. Tabs sit at the top of `#home-writing` (`:270-282`), above the Signature; TopicRow, Most read and the Series shelf stay where they are.
- **`language_priority`:** always sent on feed requests, `both` included, from the language-order context. E1 never sends `both` (`src/core/utils/language-priority.ts:13-24`), but here omission means "the saved account preference" (E2-BE-05 D5), which could differ from what the header shows if an account sync failed (E2-FE-01). The echoed value drives the divider as in E1.
- **Divider:** Following and For you with `personalized: false` are grouped by language like Latest, so `languageDividerPlacement` (`src/features/blog/languageDivider.logic.ts:27-41`) applies with `grouped: true`. For you with `personalized: true` has up to four runs (interest first, then language inside each part, E2-BE-05 D2), so it is passed `grouped: false`: no divider, no notice. Open Question names E2-BE-05 OQ2.
- **Empty states from the backend flags:**
  - For you, `personalized: false`: the list is the plain latest list; a notice above it invites choosing topics with a button that opens E2-FE-01's `ReadingPreferencesDialog` in place; after saving, the tab refetches.
  - Following, `has_follows: false`: `EmptyState` with a link to `/blog` (no author directory exists yet, `ROADMAP.md:158`).
  - Following, `has_follows: true` and empty: `EmptyState` "nothing new yet".
- **Requests:** one per tab/page/priority change, through a new `FeedService` (`apiService.get` with `signal`); an older answer is ignored after a newer one. 401 (session expired mid-view): the tab shows a sign-in prompt (`/login` with `from` = current path + search) and the session flow signs out. 429 is not specified by E2-BE-05 (no extra limit) and is handled as an error with Try again. Language-order changes reset `page` like E1 (`src/features/blog/useLanguageOrderPageReset.ts`).
- The Navbar is not touched by this ticket.

## Constraints
- No backend change.
- Release: B2-FE-4 reaches production only after B2-BE-5 (E2-BE-05) is deployed; the "Reading preferences" button needs B2-FE-1 (merged before) and B2-BE-1. Against an older backend the feed routes are 404 and the tab shows its error state, so the ordering is required.
- Design system: `BlogResultsList`, `Pagination`, `LanguageDivider`/`LanguageNotice`, `EmptyState`, `ErrorState`, `RetryAction`, `Skeleton`, `Text`, `Button`, Chakra `Tabs` as `ProfilePostsSection`; Dawn `Stagger`/`Reveal` as the existing lists use them, under the motion policy. New files get ledger rows; `design-system/pages/home.md` and `blog.md` updated.
- Interface copy in English.

## Non-Goals
- Filters on personal feeds (E2-BE-05 Non-Goal), guest personalisation, a separate Home for guests, author directory, changing the feeds' order (E2-BE-05 Open Questions 1 and 2).

## States
| State | Behaviour |
|---|---|
| Guest / auth loading | No tabs; Latest as today; stray `feed` removed after auth settles as guest |
| Latest | Today's behaviour exactly (same requests, same params) |
| Personal tab loading | List skeletons; tabs interactive (switching aborts the old request) |
| For you personalised | List, no divider |
| For you not personalised | Notice + "Choose topics" + list with E1 divider rules |
| Following, no follows | Empty state with "Browse blogs" |
| Following, follows but no posts | Empty state "nothing new yet" |
| Error / offline / 429 | `ErrorState` with Try again; tabs still usable |
| 401 | Sign-in prompt in the panel |
| Invalid `feed` value | Removed (replace), Latest shown, one request |
| `/blog` personal tab with filters in URL | Filters removed (replace), toolbar hidden |

## Proposed Copy
- Tabs: "Latest", "For you", "Following"; tablist name "Choose a list".
- For you notice: "Choose topics you like and For you puts them first. Until then, this is the latest writing." Button "Choose topics".
- Following, no follows: subject "blogs from writers you follow", next action "Follow writers you like and their new blogs appear here.", link "Browse blogs".
- Following, empty: subject "new blogs from writers you follow", next action "The writers you follow haven't published anything yet.", link "Browse blogs".
- 401: "Sign in again to see this list." link "Sign in".
- Error: failed action "load this list".
- `/blog` results heading: Latest keeps today's headings; "For you" / "From writers you follow" on personal tabs; eyebrow "Your feed".
- Home heading above the grid on personal tabs: "More for you" / "More from writers you follow" (Latest keeps "Keep reading beyond the latest post").

## Accessibility and Responsive
- `tablist` with an accessible name; arrow keys move between tabs and select (automatic activation, matching the URL change); focus stays on the tab while the list reloads; the results region announces through `BlogResultsList`'s mounted live region (`BlogResultsList.tsx:61-65`).
- The For you notice is mounted as a status region before its text appears.
- Tabs are 44 px tall, horizontally scrollable at 320 px without page scroll.
- A human checks by eye: Home and `/blog` at 320, 681, 1001, 1440 px, light and dark, each tab and empty state, reduced motion (stagger off), keyboard through tabs and pagination.

## Acceptance Criteria
- [ ] AC1 — Guests and loading show no tabs and send today's requests; signed-in readers see three tabs on Home and `/blog`.
- [ ] AC2 — URL: `feed=for-you|following` selects the tab; other values and guest `feed` are removed with replace; switching clears `page`; on `/blog` personal tabs remove and hide filters and the Series shelf.
- [ ] AC3 — Requests: `/feed/for-you` and `/feed/following` with `page`, `limit` and `language_priority` always present (including `both`), never `feed=` or garbage; stale answers ignored.
- [ ] AC4 — Divider: E1 rules for Following and non-personalised For you; none for personalised For you.
- [ ] AC5 — Empty states driven by `personalized` / `has_follows`; "Choose topics" opens the reading preferences dialog and refetches after save.
- [ ] AC6 — Errors, 401, 429, offline per States; Latest unchanged.
- [ ] AC7 — Gateway: `/?feed=for-you` and `/blog?feed=following` are `noindex-follow` with canonical `/` and `/blog`.
- [ ] AC8 — Keyboard, names, 44 px, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC9 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

# Spec: E1-FE-07 — Navbar search across posts, authors and topics

## Metadata
- Epic / Bundle: E1 / B1-FE-5 `navbar-search` (wave 3), one ticket; merges after B1-FE-3 (both edit the navbar)
- Type: brownfield
- Base: `epic-horizon-e1` after B1-FE-2 (topic path helper) and B1-FE-3 (language order context, navbar changes)
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E1-BE-07 `GET /search` (with E1-BE-06's `language_priority` boost on the posts group)

## Goal
From any page a reader types a few letters in the header and jumps straight to a matching blog, author page or topic page. A full blog search stays one keystroke away.

## Decisions
- One request per settled query: `GET /search?q=&limit=5&language_priority=` (E1-BE-07). Response groups `posts` (`data` summaries + `total`), `authors`, `topics`, always present as arrays (E1-BE-07 D9).
- Query rules: trimmed; requests start at 2 characters (one letter matches almost everything and costs a request per keystroke against a 60-per-minute limit, E1-BE-07 D8); the input stops at 100 characters (`maxLength`), the backend's limit (D2); 300 ms debounce after the last keystroke; the previous request is aborted (the API layer forwards `signal`, `src/core/services/api.service.ts:118-125`) and any late answer for an older query is ignored.
- `language_priority` comes from the E1-FE-04 context and is sent only when it is `en` or `vi`; it changes only the order of the blogs group.
- Placement:
  - `sm` and up: a search button in the header's right group, before the language-order button. It opens a popover anchored under the header with the search field and the results, following the existing Chakra `Popover` use (`src/features/author-analytics/components/AnalyticsDateRangeFilter.tsx:79-92`).
  - below `sm`: the same search panel at the top of the mobile menu (`src/app/layouts/Navbar.tsx:356-383`), because the 320 px bar has no room for another 44 px control (`Navbar.tsx:232-248`).
- Results, in this order, each group hidden when empty:
  - Blogs: title linking to the post (`toPublicPostPath`), then author, and the language label and topic name when known (`null` shows nothing); up to 5.
  - Authors: avatar or initials, name linking to the author page (`toPublicAuthorPath(id, name)`, `src/core/utils/public-author-code.mjs:93`), "{n} blogs"; up to 5.
  - Topics: name linking to the topic page (`toPublicTopicPath`, E1-FE-02), "{n} blogs"; up to 5.
  - "See all {total} blogs for "{q}"" linking to `/blog?q={q}` when the blogs group has more than it shows.
- Enter in the field goes to `/blog?q={q}` (the full, paginated blog search that exists today, `src/features/blog/useBlogArchive.ts:40,57-66`) for any non-empty query, including one character.
- Choosing a result, pressing Enter, or any route change closes the popover or the mobile menu (`Navbar.tsx:66-68` already closes the menu on navigation).
- Built from design-system primitives (`IconButton`, `Field`, `Input`, `Eyebrow`, `Text`, `ActionLink`, `AuthorIdentity`, `ErrorState`, `RetryAction`) plus Chakra `Popover`; no new design-system component. New feature files get ledger rows.

## Constraints
- No backend change.
- Release: B1-FE-5 may reach production only after B1-BE-5 (E1-BE-07) is deployed, which itself lands after B1-BE-4 (E1-BE-06) because the posts group uses its boost. Before that, `/search` 404s and the panel shows its error state.
- Interface copy in English.

## Non-Goals
- A full search page for authors and topics (E1-BE-07 non-goal).
- Searching tags (they have `/tags/search`).
- A global keyboard shortcut to open search.
- Recent searches or suggestions.

## States
| State | Panel |
|---|---|
| Closed | Search button only (`sm`+) / field at the top of the mobile menu |
| Fewer than 2 characters | Hint line; no request |
| Waiting for debounce / loading | "Searching..." stays visible; previous results stay dimmed until replaced; nothing is announced while loading |
| Results | Groups with headings; live region announces the counts once |
| No results | One line naming the query, and a link to search all blogs |
| 429 | Rate-limit message; no automatic retry |
| Other error (network, 5xx, 404 before E1-BE-07) | Error line with "Try again" |
| Post with `topic: null` / `language: null` | Only the fields that exist |
| Author without avatar | Initials (`AuthorIdentity`) |
| Route change, result chosen, Enter, Escape | Popover or menu closes; Escape returns focus to the trigger |

## Proposed Copy
- Trigger accessible name: "Search Horizon"
- Field label (visually hidden): "Search Horizon"; placeholder: "Search blogs, authors, topics"
- Hint: "Type at least 2 characters, or press Enter to search all blogs."
- Loading: "Searching..."
- Group headings: "Blogs", "Authors", "Topics"
- Counts: "{n} blog" / "{n} blogs"
- See all: "See all {total} blogs for "{q}""
- Live announcement: "{a} blogs, {b} authors and {c} topics found." (zero groups omitted)
- No results: "Nothing matches "{q}"." + link "Search all blogs for "{q}""
- 429: "Too many searches in a short time. Wait a moment, then try again."
- Error: "Search isn't available right now." + button "Try again"

## Accessibility and Responsive
- The trigger is a real button with `aria-expanded` and `aria-controls`; opening moves focus to the field; Escape closes and returns focus to the trigger (Chakra `returnFocusOnClose`).
- The results are lists of ordinary links under `h2`-level group headings inside the panel (no ARIA combobox: Tab and Shift+Tab move through results; ArrowDown from the field moves to the first result as a convenience). Each post link's accessible name is its title; metadata is plain text after it.
- Live region `role="status"` stays mounted and announces nothing while a query is loading; it announces the final counts (or the empty, 429 or error line) once per settled query, not per keystroke. "Searching..." is visible text only.
- 44 px targets for the trigger and every result row.
- A human checks by eye: 320 (panel inside the mobile menu, no horizontal scroll, long titles wrap), 640, 768, 1024, 1440 px; light and dark; keyboard only (open, type, Tab through results, Escape); reduced motion (popover uses no motion beyond Chakra's default fade, which the theme's reduced-motion handling must cover; owner confirms).

## Acceptance Criteria
- [ ] AC1 — The search opens from a header button at `sm` and up and sits at the top of the mobile menu below `sm`; the 320 px header is unchanged.
- [ ] AC2 — No request below 2 characters; a 300 ms debounce; at most one request in flight (older aborted, late answers ignored); `q` never longer than 100 characters; `language_priority` sent only for `en`/`vi`.
- [ ] AC3 — Results show blogs, authors and topics groups with correct links (post code path, author code path, topic path), counts and optional language/topic; empty groups are hidden; "See all" appears when there are more blogs.
- [ ] AC4 — Enter navigates to `/blog?q=`; choosing a result or navigating closes the panel; Escape closes and returns focus to the trigger.
- [ ] AC5 — Loading, no-results, 429 and error states show their copy; "Try again" repeats the last query.
- [ ] AC6 — 320-1440 px, light and dark, keyboard and screen reader (owner by eye).
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

# Spec: E1-FE-05 — `/blog` filters: topic, language, sort

## Metadata
- Epic / Bundle: E1 / B1-FE-3 `language-and-filters` (wave 3), after E1-FE-04 in the same branch
- Type: brownfield
- Base: `epic-horizon-e1` after B1-FE-2, plus E1-FE-04
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E1-BE-06 (`topic`, `language`, `sort` on `/posts/summaries`; `topic`, `language` on `/search/posts`; echoed `sort`), E1-BE-04 (`topic=`), E1-BE-04 `GET /topics` for the options

## Goal
On `/blog` a reader narrows the archive to one topic and one language and orders it by latest or most read, together with the existing search and tag chips. Every choice lives in the URL, so back, forward and shared links keep it.

## Decisions
- Three new query parameters on `/blog`, next to `q`, `tags` and `page` (`src/features/blog/useBlogArchive.ts:40-42`): `topic` (a slug), `language` (`en` | `vi`), `sort` (`latest` default | `most_read`). Defaults are never written to the URL. Any change clears `page` (as `useBlogArchive.ts:153-169`).
- Sanitising before any request (the backend answers 400 to bad values, E1-BE-06 API Contract): a `language` or `sort` outside its set, or a `topic` that is not a slug (`isTopicSlug`, E1-FE-02), is removed from the URL with `replace` and not sent.
- A valid slug that is not among the offered topics (unknown, hidden, or with no blogs) is still sent; the backend returns its posts (hidden) or nothing (unknown, E1-BE-04 D6-D7). The control shows it as a selected extra option, named from `GET /topics/{slug}` (or by the slug itself when that is a 404), so the screen never claims a different filter than the one applied.
- Controls live in the design system's `FilterBar`, which already supports a sort select (`src/design-system/patterns/posts/FilterBar.tsx:54-56,146-163`) that nothing uses yet. It gains a generic list of filter selects (`facets`) for Topic and Language, and the active-filter row lists them with remove buttons (`discovery.logic.ts:83-114`).
- Topic options: "Any topic" plus the visible topics with at least one blog, from `usePublicTopics` (E1-FE-03), in the API order. While the list loads or if it fails, the select shows only "Any topic" (plus an applied slug); the rest of the bar works.
- Language options: "Any language", "English only", "Vietnamese only". The wording is deliberately different from the header's "Language order" (E1-FE-04): this one filters, that one orders. Posts with no detected language are excluded by a language filter (E1-BE-06 D4).
- Sort options: "Latest", "Most read". Which endpoint the archive uses is unchanged (`src/core/services/blog.service.ts:134-152`):
  - no `q` and no tags: `/posts/summaries` with `topic`, `language`, `sort`, `language_priority`;
  - with `q` or tags: `/search/posts` with `q`, `tags`, `topic`, `language`, `language_priority`. Search has no `sort` (E1-BE-06 per-endpoint table), so the sort select is disabled with a hint, `sort` stays in the URL and is not sent, and the results heading says they are ordered by relevance.
- When `sort=most_read` comes back as `"sort": "latest"` (analytics off or no ranking, E1-BE-06 D7), a notice says so; the control keeps "Most read" because that is the reader's choice.
- With a `language` filter the language divider from E1-FE-04 is never drawn (`languageFiltered: true`).
- The Series shelf shows only on page 1 with no search, tag, topic or language filter and the default sort (`src/features/blog/pages/BlogPage.tsx:92`).
- SEO: filtered `/blog` URLs are already `noindex-follow` with canonical `/blog` (`scripts/seo/urls.mjs:166-178`); this ticket only adds tests for the new parameters. The topic pages (E1-FE-02) are the indexable entry by topic.

## Constraints
- No backend change.
- Release: B1-FE-3 may reach production only after B1-BE-4 (E1-BE-06) is deployed. Before it, `language` and `sort` would be ignored or rejected and search would ignore `topic`.
- Design-system change: `FilterBar` and `discovery.logic.ts` gain facets; the gallery shows the new states so `yarn coverage:design-system` stays clean. No new pattern.
- The tag chips keep filtering in place and keep their behaviour.

## Non-Goals
- Sorting search results (not in E1-BE-06).
- Filters on tag, topic or author pages.
- Multi-select topics or languages.

## States
| State | Behaviour |
|---|---|
| Default `/blog` | Today's page; selects at "Any topic", "Any language", "Latest" |
| Topic list loading or failed | Topic select offers only "Any topic" (plus an applied slug); rest works |
| Filter applied, results | Results heading "Filtered blogs"; count line; active chips for each filter |
| Filter applied, no results | Existing empty state, "Clear all filters" |
| Search or tag active | Sort select disabled with hint; topic and language still apply |
| Most read requested, ranking unavailable | Notice above the results; latest order shown |
| Invalid `language`/`sort`/non-slug `topic` in URL | Removed from the URL, not sent |
| Unknown valid slug in URL | Sent; empty state; select shows the slug |
| Language filter + language order set | Order sent, no divider |
| Loading / error | Unchanged archive states |

## Proposed Copy
- Select labels (visually hidden, as "Sort blogs" today, `FilterBar.tsx:148`): "Filter by topic", "Filter by language", "Sort blogs"
- Topic options: "Any topic", then each topic name
- Language options: "Any language", "English only", "Vietnamese only"
- Sort options: "Latest", "Most read"
- Disabled sort hint: "Search results are ordered by relevance."
- Most-read fallback notice: "Most read isn't available right now, so the newest blogs come first."
- Active chips: "Topic: {name or slug}" / remove "Remove the {name} topic filter"; "Language: English only" / remove "Remove the language filter"; sort is not a chip
- Results eyebrow: "Latest blogs" or "Most read"; heading: "Blogs worth reading next" (default), "Filtered blogs" (topic or language only), "Search results" (q or tags, as today)
- Empty next action with filters: "Try a broader phrase, or clear the filters."

## Accessibility and Responsive
- Each select has a programmatic label; the disabled sort select carries its hint through `aria-describedby`.
- Changing a select updates the list without moving focus; the count line already announces politely (`BlogPage.tsx:84-88`).
- The notice uses `role="status"`.
- Remove buttons name the filter they remove (existing rule, `FilterBar.tsx:8-12`).
- A human checks by eye: the filter bar wraps to one control per line at 320 px with no horizontal scroll; 768, 1024, 1440 px; light and dark; keyboard through search, the three selects, tag chips and active chips; reduced motion (list reflow is already policy-driven, `BlogResultsList.tsx:90-95`).

## Acceptance Criteria
- [ ] AC1 — Choosing a topic, a language or a sort writes `topic`, `language`, `sort` to the URL (defaults omitted), clears `page`, and back/forward restore the controls and the list.
- [ ] AC2 — Without `q` or tags the archive asks `/posts/summaries` with `topic`, `language`, `sort` and the language order; with `q` or tags it asks `/search/posts` with `topic` and `language` and never sends `sort`.
- [ ] AC3 — Invalid `language`, `sort` or non-slug `topic` values are removed from the URL and never sent; a valid unknown slug is sent and shown as selected.
- [ ] AC4 — Topic options are "Any topic" plus visible topics with blogs; a topic list failure leaves the rest of the bar working.
- [ ] AC5 — A `most_read` request answered with `sort: latest` shows the fallback notice.
- [ ] AC6 — With a language filter no language divider is drawn; with search the sort select is disabled with its hint.
- [ ] AC7 — Active-filter chips list the topic and language filters with named remove buttons; "Clear all filters" clears them too; the Series shelf hides while any of them is active.
- [ ] AC8 — Filtered `/blog` URLs stay `noindex-follow` with canonical `/blog` in the gateway.
- [ ] AC9 — 320-1440 px, light and dark, keyboard (owner by eye).
- [ ] AC10 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

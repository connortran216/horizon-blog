# Spec: E1-FE-02 — Topic page `/topics/:topic`, gateway and sitemap

## Metadata
- Epic / Bundle: E1 / B1-FE-2 `topic-pages` (wave 2), together with E1-FE-03; this ticket first
- Type: brownfield
- Base: `epic-horizon-e1` (E0 merged, including B0-FE-4 `home-trending`)
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contracts: E1-BE-01 (post `topic`), E1-BE-02 (post `language`), E1-BE-04 (`GET /topics/{slug}`, `topic=` filter)

## Goal
Every topic has a public landing page at `/topics/{slug}`: its name, description, how many blogs it has, who writes there most, and its blogs with the `/blog` cards and pager. Posts link to their topic. Crawlers get the same page from the SEO gateway, and the sitemap lists every visible topic that has a blog. This ticket also lands, once for the epic, the post-level `topic` and `language` fields in the app and the gateway, so later tickets only consume them.

## Decisions
- Route `/topics/:topic`, where `:topic` is the slug (`^[a-z0-9]+(-[a-z0-9]+)*$`, 1-64; E1-BE-03 D4). A shared helper `src/core/utils/public-topic-path.mjs` builds and reads the path for the app and the gateway (the model is `src/core/utils/public-tag-path.mjs:92-120` and its guard test `public-tag-path.test.ts:83-100`). It also builds the API path `/topics/{slug}`, so the guard test can forbid every hand-built `/topics/` string outside the helper, API calls included.
- A segment that only differs by letter case (`/topics/Engineering`) is redirected to the lowercase slug, in the app (replace) and the gateway (301), as tag pages do (`src/features/tags/useTagArchive.ts:46-50`, `scripts/seo/urls.mjs:257-264`). Anything else that is not a slug is not found without a backend request.
- Data: `GET /topics/{slug}` (name, description, `hidden`, `post_count`, `top_authors`) and `GET /posts/summaries?topic={slug}` for the list, both in parallel. A detail 404 is "unknown topic". The list is trusted only if every returned post carries `topic.slug === slug`; otherwise it is treated as empty, because a backend that does not know `topic=` would return the whole archive (E1-BE-04 D6 says unknown slugs return empty; the guard covers a backend deployed before E1-BE-04 or one that regresses).
- Page: Dawn header like the tag page (`src/features/tags/pages/TagPage.tsx:35-56`): eyebrow "Topic", the name as display heading, the description as prose, the count line; then "Who writes here" (top authors, up to 5, linking to their author pages via `toPublicAuthorPath`); then `BlogResultsList` (`src/features/blog/components/BlogResultsList.tsx:56-193`). No new card or list pattern.
- Hidden topic: the page renders normally for readers (posts and all); the gateway serves it `noindex-follow` and it is never in the sitemap.
- Visible topic with zero blogs: the app shows the empty state; the gateway serves page 1 with 200 and `noindex-follow` (the topic exists and is about to fill up), and 404s any later page. It is not in the sitemap.
- Unknown topic: app empty state "We couldn't find that topic" with a link to `/blog`; gateway 404. Past-the-end page: the app keeps the count and pager (as `useTagArchive.ts:71-77`); the gateway 404s and caches nothing.
- Sitemap: visible topics from `GET /topics` (hidden ones are never returned, E1-BE-04 D1) with at least one published post counted from the posts the sitemap already loads, paginated at the gateway page size. Threshold constant `TOPIC_SITEMAP_MIN_POSTS = 1` (roadmap: a topic with no blog is not in the sitemap; tags use 3).
- Topic on posts: `PostSummary` gains `topic` (`{ name, href } | null`). Post cards, the Featured story and the Signature story show it as a small kicker link above the title, in the eyebrow position, separate from the tag chips; the reader header shows the same kicker above the title. `null` renders nothing. On a topic's own page the cards leave the kicker out explicitly, through a `withTopic: false` option on `toPostSummary` like the existing `withAuthor` (`src/features/blog/postSummary.presentation.ts:26-31`). The word-overlap rule used for card labels (`resolveHierarchyLabel`, `src/design-system/patterns/posts/hierarchy.logic.ts:138-151`) is not reused: it would also hide "AI" on any list whose heading merely contains that word, such as the tag page "#ai". The gateway article fallback lists the topic as a link.
- Shared post fields owned here: `topic` (`{ id, slug, name } | null`) and `language` (`'en' | 'vi' | null`) on `PublicPostRecord`, `PublicPostSummaryRecord` and `BlogPostSummary` (`src/core/types/blog.types.ts:88-122,194-214`), both mappers (`src/core/utils/blog-mapping.utils.ts:50-106`), and the gateway normalizers (`scripts/seo/backend.mjs:72-90,113-133`). A malformed value from the API maps to `null`. A shared helper `src/core/utils/post-language.mjs` (`normalizePostLanguage`, `POST_LANGUAGES`, `OG_LOCALE_BY_LANGUAGE`) is created here for E1-FE-04 and E1-FE-06.
- Page sizes: the app lists 10 per page (`TagPage.tsx:26`, `BlogPage.tsx:30-34`), the gateway and sitemap 9 (`scripts/seo/urls.mjs:59-62`). The topic page copies both sides as they are today, like the tag page; unifying them is an Open Question in the plan.

## Constraints
- No backend change. Uses only `GET /topics`, `GET /topics/{slug}`, `GET /posts/summaries?topic=`, and the post-level `topic`/`language` fields.
- Release: B1-FE-2 may reach production only after B1-BE-1 (E1-BE-01/02) and B1-BE-2 (E1-BE-04) are deployed. Before B1-BE-2 the detail call 404s, so every topic page would read "not found" and the sitemap step would fail.
- Built from existing design-system primitives and patterns with Dawn motion (`SignalRoute`, `SignalTarget`, `SignalLine`, `Reveal`). New exports and new feature files recorded in the design-system ledger and gallery so `yarn coverage:design-system` stays clean.
- Tags keep their pages and their "Tag" wording; topics are a separate concept with the wording "Topic".

## Non-Goals
- Topic rows on Home and `/blog` (E1-FE-03), the `/blog` topic filter (E1-FE-05), language priority on this list (E1-FE-04 adds it), SEO language tags (E1-FE-06).
- A topic index page listing all topics.
- Following a topic (E2).

## States
| State | App | Gateway |
|---|---|---|
| Loading | Header skeleton line + `BlogResultsList` skeletons | — |
| Visible topic with blogs | Full page | 200, `index-follow`, canonical `/topics/{slug}` (`?page=N` after page 1) |
| Visible topic, 0 blogs | Header + empty state | 200 page 1 `noindex-follow`; later pages 404 |
| Hidden topic | Full page, no notice | 200, `noindex-follow`, not in sitemap |
| Unknown or malformed slug | "We couldn't find that topic" + link to `/blog` | 404, nothing cached |
| Case variant | Replaced by the lowercase URL | 301 to the lowercase URL |
| Page past the end | Count and pager stay, no cards | 404, nothing cached |
| Detail request failed | `ErrorState` with retry for the page | 503 (existing rule, `scripts/seo/server.mjs:469-482`) |
| List request failed | Header shown; list `ErrorState` with retry | 503 |
| Extra query (`?utm_source`, `?sort`) | Ignored | `noindex-follow`, clean canonical |
| Post with `topic: null` | No kicker on its card or header | No topic line in the article fallback |
| Top authors empty | Section hidden | Section omitted |

## Proposed Copy
- Eyebrow: "Topic"
- Heading: the topic name, e.g. "Engineering"
- Count line: "{n} blog" / "{n} blogs" (`pluralise`)
- Top authors heading: "Who writes here"; each: author name + "{n} blog(s) in {topic}"
- Results eyebrow: "Latest blogs"; results heading: "Blogs in {topic}"
- Empty state (known topic): subject "blogs"; next action "Nothing has been published in this topic yet. Keep browsing the latest writing across Horizon."; link "Browse all blogs"
- Not found: heading "We couldn't find that topic"; next action "It may have been renamed, or the address has a typo."; link "Browse all blogs"
- Retry: failedAction "load this topic" (page) / "load the blogs in this topic" (list)
- Kicker accessible name: "Topic: {name}"
- Gateway title: "{name} - Topic" / "{name} - Topic - Page {n}"; description: the topic description, cut at 160 characters on a word boundary; breadcrumb "Home / Blog / {name}"

## Accessibility and Responsive
- The kicker is a real link raised above the card's full-card overlay, like the tag chips (`PostCard.tsx:151-152,170-175`), so it is reachable by Tab and works with modified click; its accessible name says it is a topic.
- One `h1` (topic name); "Who writes here" and the results are `h2` sections with headings.
- The count line is `aria-live="polite"` as on the tag page (`TagPage.tsx:48-52`).
- Motion: header uses `SignalRoute` (mount); reduced motion falls back through the design system's motion policy.
- A human checks by eye: 320, 768, 1024, 1440 px in light and dark; a long topic name and a 2,000-character description wrap without horizontal scroll; kicker plus a "Most read" label on Home cards do not crowd at 320 px; Tab order on a card (kicker, tags, title, author).

## Acceptance Criteria
- [ ] AC1 — `/topics/{slug}` shows the topic's name, description, count, top authors and its published blogs newest first with working `?page` pagination.
- [ ] AC2 — Unknown or malformed slug: app not-found state with a link to `/blog`, no list request for a malformed slug; case variants redirect to the lowercase slug in app and gateway.
- [ ] AC3 — A list whose posts do not all carry the topic is treated as empty, in the app and the gateway.
- [ ] AC4 — Hidden topic: app page renders; gateway `noindex-follow`; never in the sitemap.
- [ ] AC5 — Gateway: canonical, title, description, `CollectionPage` + `BreadcrumbList` JSON-LD per topic page; 404 for unknown topic and past-the-end page with nothing cached; page 1 of a visible empty topic is 200 `noindex-follow`.
- [ ] AC6 — Sitemap lists exactly the visible topics with at least one published post, paginated at the gateway page size.
- [ ] AC7 — Cards, Featured, Signature and the reader header show the topic kicker linking to the topic page; `topic: null` shows nothing; the kicker is dropped on its own topic page.
- [ ] AC8 — `topic` and `language` are mapped on every post record in the app and the gateway; malformed values become `null`.
- [ ] AC9 — No source file builds a `/topics/` path by hand (guard test).
- [ ] AC10 — Works at 320-1440 px, light and dark (owner by eye).
- [ ] AC11 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

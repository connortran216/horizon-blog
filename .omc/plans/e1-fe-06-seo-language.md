# Plan: E1-FE-06 — SEO by language: `lang`, `og:locale`, `inLanguage`, `/feed.xml?lang=`

Spec: `.omc/specs/deep-interview-e1-fe-06-seo-language.md`. Bundle B1-FE-4 `seo-language` (wave 3), one ticket. Contracts: E1-BE-02 post `language`; E1-BE-06 `language=` on `GET /posts`. Consumes `post-language.mjs` and the normalized `language` from E1-FE-02.

## Requirements Summary
- `lang` on the reader `<article>` (app and gateway fallback) and on gateway list items; `<html lang="en">` unchanged.
- `og:locale` `vi_VN`/`en_US` per article page; site default elsewhere and for `null`.
- `BlogPosting.inLanguage` per post, omitted for `null`.
- `/feed.xml?lang=en|vi`: backend filter plus local guard, channel language/title/self link, empty feed allowed, invalid `lang` 404 before any backend call; `dc:language` per item in every feed.
- Head alternates for the two language feeds.

## Acceptance Criteria
1. AC1 — Article `lang` in app and gateway; none for `null`; `<html lang>` stays `en`.
2. AC2 — `og:locale` per article; default otherwise.
3. AC3 — `inLanguage` per article; omitted for `null`.
4. AC4 — Language feeds correct, guarded, declared; empty feed is 200.
5. AC5 — Invalid `lang` 404 without backend; unfiltered feed unchanged except `dc:language`.
6. AC6 — Head alternates with `hreflang`.
7. AC7 — All gates pass; owner screen-reader and link-preview checks.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements. Do not run Prettier on `scripts/seo`.

- [x] 1. Feed URL policy (AC4, AC5). `scripts/seo/urls.mjs:133-135`: for `/feed.xml` read `url.searchParams.getAll('lang')`: none -> `{ kind: 'feed', language: undefined }`; exactly one value in `POST_LANGUAGES` (E1-FE-02) -> `{ kind: 'feed', language }`; anything else -> `{ kind: 'not-found', ... }`. Tests in `urls.test.mjs`: `classifies /feed.xml?lang=vi and en as language feeds`, `is not found for an unknown, uppercase, empty or repeated lang`, `keeps /feed.xml without lang as the full feed and ignores other parameters`.
- [x] 2. Backend (AC4). `scripts/seo/backend.mjs` `listPublishedPosts` (`:322-346`) and `listAllPublishedPosts` (`:437-446`) accept `language`; the query adds `language` only when given; cache keys become `posts:${page}:${limit}:${language ?? 'all'}` and `posts:all:${limit}:${language ?? 'all'}`. Tests in `backend.test.mjs`: `asks /posts with language=vi for a language feed`, `keeps the full-list request unchanged without a language`, `keeps the language lists apart in the cache`.
- [x] 3. RSS (AC4, AC5). `scripts/seo/feeds.mjs` `renderRss({ origin, posts, config, language })` (`:160-198`): when `language` is set, keep only `post.language === language` (the guard), title `"Horizon Blog - English|Vietnamese"`, description suffix, `<language>` = `language`, `atom:link` self href `/feed.xml?lang={language}`; for every item with a known language add `<dc:language>{language}</dc:language>`. Tests in `feeds.test.mjs`: `renders a Vietnamese feed with only Vietnamese posts`, `drops posts of another or unknown language even if the backend sent them`, `renders an empty language feed as a valid channel`, `declares the channel language, title and self link`, `adds dc:language to items with a known language`, and the existing `renders newest-first RSS entries with stable canonical links and escaped text` (`:236`) still passes unchanged for the full feed.
- [x] 4. Feed serving (AC4, AC5). `scripts/seo/server.mjs:707-728`: when `policy.kind === 'feed'` pass `{ language: policy.language }` to `listAllPublishedPosts` and `language` to `renderRss`; the sitemap call is unchanged. A `not-found` feed URL takes the existing HTML 404 path without touching the backend. Tests in `server.test.mjs`: `serves a Vietnamese feed from the language-filtered list`, `404s /feed.xml?lang=fr without asking the backend`, and the existing `serves valid robots, sitemap, and RSS instead of application HTML` (`:535`) unchanged.
- [x] 5. Metadata (AC2, AC3, AC6). `scripts/seo/metadata.mjs` `createPageMetadata` (`:46-81`) takes an optional `locale` (default `config.locale`); `server.mjs` article branch (`:336-355`) passes `OG_LOCALE_BY_LANGUAGE[post.language]` when known. `createArticleSchemas` (`:160-219`): `inLanguage: post.language` when known, key omitted otherwise (other schema builders keep `config.language`). `renderHead` (`:267-306`): after the site feed link (`:281`), two `rel="alternate"` RSS links with `hreflang="en"`/`"vi"` to `/feed.xml?lang=en|vi` and the titles in the spec. Tests in `metadata.test.mjs`: `declares og:locale vi_VN for a Vietnamese article`, `keeps en_US for an article with no language`, `sets inLanguage from the post and omits it when unknown`, `links both language feeds with hreflang`; `server.test.mjs` > `serves a Vietnamese article with vi_VN and inLanguage vi`.
- [x] 6. Gateway markup (AC1). `scripts/seo/render.mjs`: `renderArticle` (`:152`) writes `<article lang="{language}">` when known; `renderPostList` (`:40`) the same per item. `injectDocument` (`:344-362`) is not changed, so `<html lang="en">` stays. Tests in `render.test.mjs`: `marks a Vietnamese article with lang="vi"`, `writes no lang for an article with no language`, `marks list items with their language`, `leaves the html lang of the document as en` (through `injectDocument` on a fixture `index.html`).
- [x] 7. App reader (AC1). `src/design-system/patterns/reader/ReaderFrame.tsx`: optional `lang?: string` prop placed on the `<Box as="article">` (`:210`); gallery state `with language` in `ReaderFrameEntry` (`src/design-system/gallery/entries/reader.tsx:80-85`) and `registry.ts`. `src/features/blog/components/BlogReaderFrame.tsx` passes `lang={post.language ?? undefined}` to the `ReaderFrame` at `:287`. Tests: new `src/design-system/patterns/reader/ReaderFrame.lang.test.tsx` (static markup, as `toc.render.test.tsx`) > `puts lang on the article element`, `renders no lang attribute without one`; `BlogReaderFrame.test.tsx` > `declares the post language on the article`, `declares nothing for a post with no language`.
- [x] 8. Docs (AC7). `docs/agent-guides/domain.md`: language declaration rules (article-scoped `lang`, `og:locale`, `inLanguage`, feeds); `docs/agent-guides/project-reference.md`: `/feed.xml?lang=en|vi`; `design-system/pages/reader.md`: the article `lang`. Regenerate `design-system/coverage-report.md` (gallery state).

## Files Touched
scripts/seo/urls.mjs; scripts/seo/urls.test.mjs; scripts/seo/backend.mjs; scripts/seo/backend.test.mjs; scripts/seo/feeds.mjs; scripts/seo/feeds.test.mjs; scripts/seo/server.mjs; scripts/seo/server.test.mjs; scripts/seo/metadata.mjs; scripts/seo/metadata.test.mjs; scripts/seo/render.mjs; scripts/seo/render.test.mjs; src/design-system/patterns/reader/ReaderFrame.tsx; src/design-system/patterns/reader/ReaderFrame.lang.test.tsx (new); src/design-system/gallery/entries/reader.tsx; src/design-system/gallery/registry.ts; src/features/blog/components/BlogReaderFrame.tsx; src/features/blog/components/BlogReaderFrame.test.tsx; docs/agent-guides/domain.md; docs/agent-guides/project-reference.md; design-system/pages/reader.md; design-system/coverage-report.md (generated)

## Patterns to Follow
- Feed and sitemap serving: `scripts/seo/server.mjs:707-745`; RSS rendering `feeds.mjs:160-198`.
- Query validation before the backend: `parsePage` and `not-found` in `urls.mjs:102-109,166-171`.
- A filter the backend might ignore, guarded locally: `backend.mjs:420-432`.
- Managed head tags swapped on client navigation: `metadata.mjs:262-305`, `src/components/seo/ClientSeoSync.tsx:33-58`.

## Risks
- Scope of `lang`: the roadmap's complaint (`ROADMAP.md:44`, U8) names `lang="en"` on Vietnamese posts. This plan fixes it at the article, not the document; see ADR. If the owner wants `<html lang>` per page, the work grows (gateway `injectDocument`, `ClientSeoSync` copying the attribute on every navigation, `lang="en"` on header and footer).
- `og:locale` `en_US` for a post whose language is unknown is the site default, not a claim about the post; after the backfill (E1-BE-05) almost no published post is `null`.
- Language feeds load full posts (`GET /posts` with content) like the full feed; with the backend filter the volume is the language's share. Cached per language (step 2).
- Feed readers cache by URL; the unfiltered feed's items gain `dc:language`, which readers ignore if unknown.
- Shared files with other E1 FE tickets and merge order:
  - `scripts/seo/backend.mjs`, `server.mjs`, `metadata.mjs`, `render.mjs`, `feeds.mjs` and their tests — E1-FE-02 (topic pages, normalizers, sitemap). B1-FE-4 merges after B1-FE-2.
  - `scripts/seo/urls.mjs`, `urls.test.mjs` — E1-FE-01 (private branch), E1-FE-02 (topic kind), E1-FE-05 (test). Different blocks of the file.
  - `BlogReaderFrame.tsx`, `BlogReaderFrame.test.tsx` — E1-FE-02 (topic kicker).
  - Gallery `registry.ts`, `coverage-report.md`, `domain.md`, `project-reference.md` — other bundles.
  - Wave 3 merge order: B1-FE-3, then this bundle, then B1-FE-5.

## Verification
`yarn test scripts/seo` ; `yarn test src/design-system/patterns/reader src/features/blog` ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. After the build: `PORT=3100 PUBLIC_SITE_URL=http://127.0.0.1:3100 yarn preview:meta`, then check one `vi` article, one `en` article and one with no language (view source: `<article lang>`, `og:locale`, JSON-LD), `/feed.xml`, `/feed.xml?lang=vi`, `/feed.xml?lang=fr` (404). Owner: VoiceOver on a Vietnamese post (navbar English, article Vietnamese); a link-preview debugger on one `vi` post.

## ADR
- Decision: declare the language on the article element, not on `<html>`; per-article `og:locale` and `inLanguage`; language feeds from the backend filter with a local guard.
- Drivers: the interface stays English; correct screen-reader behaviour for both the chrome and the post; client navigation must stay correct without new syncing code; never trust a filter the backend might ignore.
- Alternatives: `<html lang>` per page (the English navigation would be read with a Vietnamese voice on every Vietnamese post, and `ClientSeoSync` would need to copy the attribute on each navigation); filtering the full list locally without `language=` (works with E1-BE-02 alone but downloads every full post per language feed build).
- Why chosen: matches WCAG "language of parts" for a mixed page; zero client sync; smallest gateway change.
- Consequences: crawlers that read only `<html lang>` still see `en`; `og:locale` and `inLanguage` carry the per-post signal.
- Follow-ups: if the interface is translated (round 4), revisit `<html lang>`.

## Open Questions
- Should `<html lang>` follow the post instead (larger change, see Risks)? Recommendation: no; keep article-scoped `lang`.
- No BE gap: E1-BE-02 and E1-BE-06 provide everything.


## Owner-Side Decisions on Open Questions (2026-11-29)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on each open question; these override anything above that conflicts.
- Schema S1 as approved: no schema change beyond migrations 000023 and 000024.
- The ten seed topics are final: Engineering, AI, Product, Design, Career, Teamwork, Startup, Productivity, Learning, Life; slug is the lowercase name. Descriptions can be edited later in the admin screen.
- Language is detected by the AI in the publish-time job.
- Topics are hidden, never deleted; slugs never change.
- Every other open question takes the recommendation written in this plan.
- Any command or reindex that touches production data runs only with the owner's separate approval.

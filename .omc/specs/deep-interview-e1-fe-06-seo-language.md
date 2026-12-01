# Spec: E1-FE-06 — SEO by language: `lang`, `og:locale`, `inLanguage`, `/feed.xml?lang=`

## Metadata
- Epic / Bundle: E1 / B1-FE-4 `seo-language` (wave 3), one ticket; merges after B1-FE-2 (shared gateway files) and after B1-FE-3 in the wave-3 order
- Type: brownfield
- Base: `epic-horizon-e1` after B1-FE-2 (post `language` already mapped in the app and the gateway by E1-FE-02)
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contracts: E1-BE-02 (post `language`), E1-BE-06 (`language=` filter on `GET /posts`)

## Goal
A Vietnamese post is declared Vietnamese and an English post English: in the article's `lang`, in `og:locale`, and in the `BlogPosting` JSON-LD `inLanguage`. Readers can subscribe to one language with `/feed.xml?lang=en` or `/feed.xml?lang=vi`. Posts whose language is not known yet keep today's site defaults and never claim a language.

## Decisions
- Scope of `lang`: the article, not the whole document. The interface stays English (binding), so `<html lang="en">` (`index.html:2`) stays; the article element carries `lang="vi"` or `lang="en"` when the post's language is known. This is WCAG 3.1.2 "language of parts": a screen reader reads the navigation in English and the post in Vietnamese. In the app it is a `lang` prop on `ReaderFrame`'s `<article>` (`src/design-system/patterns/reader/ReaderFrame.tsx:210`), passed by `BlogReaderFrame`; in the gateway fallback it is the `<article>` in `renderArticle` (`scripts/seo/render.mjs:152`) and each `<article>` in post lists (`render.mjs:40`). Because React renders it, client-side navigation needs no extra sync.
- `og:locale` per article page: `vi_VN` or `en_US` from the post's language (`OG_LOCALE_BY_LANGUAGE`, E1-FE-02); every other page, and an article with `language: null`, keeps the site default `en_US` (`scripts/seo/config.mjs:23`). Client navigation already swaps every managed head node from the gateway's HTML (`src/components/seo/ClientSeoSync.tsx:33-50`; all head tags are managed, `scripts/seo/metadata.mjs:262-305`), so the app follows without new code.
- `inLanguage` on the article's `BlogPosting` (`metadata.mjs:160-178`): the post's language; omitted when `null` (no claim beats a wrong claim). Site, Blog, tag and topic collection schemas keep `config.language` (they describe the English interface).
- Language feeds: `/feed.xml?lang=en` and `/feed.xml?lang=vi`.
  - The gateway asks `GET /posts?language={lang}&status=published` (E1-BE-06) and, because a backend that ignores `language` would return every post, also drops any item whose normalized `language` differs. Posts with `language: null` are never in a language feed.
  - The channel declares that language (`<language>vi</language>`), a title naming it, and an `atom:link rel="self"` with the `?lang=` URL. A language with no posts yet is a valid, empty feed (200), because it is a subscription address.
  - `lang` must be exactly one value, `en` or `vi`; anything else (`fr`, `EN`, empty, repeated) is not found, decided before any backend request. Other query parameters stay ignored, as today.
  - The unfiltered `/feed.xml` is unchanged except each item gains `<dc:language>` when its language is known.
- Feed discovery: every page's head lists the two language feeds as `rel="alternate"` RSS links with `hreflang`, after the existing site feed link (`metadata.mjs:281`).
- Dependency: the hard dependency is E1-BE-02 (the field) plus E1-BE-06 (the `language=` filter the feed asks for). The local guard makes the feed correct even if the filter were missing, but the plan does not rely on that: without the filter the gateway would download every full post to build a language feed.
- Sitemap: no change. This ticket shares `feeds.mjs` with E1-FE-02's sitemap work only because `renderRss` and `renderSitemap` live in the same file (`scripts/seo/feeds.mjs:60,160`).

## Constraints
- No backend change.
- Release: B1-FE-4 may reach production only after B1-BE-1 (E1-BE-02) and B1-BE-4 (E1-BE-06) are deployed.
- No Prettier over `scripts/seo`.
- Design-system change limited to one optional `lang` prop on `ReaderFrame`, shown in the gallery.

## Non-Goals
- Translating the interface or setting `<html lang>` per page.
- `hreflang` alternates between translations (posts are not translated copies).
- Language feeds linked from the footer (the head links are the discovery path; a footer change can follow if wanted).
- Card-level `lang` in app lists (E1-FE-04 owns the card surfaces).

## States
| Case | Article (`lang`) | `og:locale` | `inLanguage` | Feeds |
|---|---|---|---|---|
| Post `vi` | `lang="vi"` on the article | `vi_VN` | `vi` | in `/feed.xml` and `?lang=vi` |
| Post `en` | `lang="en"` on the article | `en_US` | `en` | in `/feed.xml` and `?lang=en` |
| Post `null` | no `lang` attribute | `en_US` (site default) | omitted | only in `/feed.xml` |
| Any non-article page | — | `en_US` | unchanged | — |
| `/feed.xml?lang=vi`, no `vi` post | — | — | — | 200, empty channel declaring `vi` |
| `/feed.xml?lang=fr` (or `EN`, empty, repeated) | — | — | — | 404, no backend request |
| Backend ignores `language` | — | — | — | items of other languages dropped |
| Backend failure | — | — | — | 503 `no-store` (existing, `scripts/seo/server.mjs:729-743`) |

## Proposed Copy
- Feed channel titles: "Horizon Blog - English", "Horizon Blog - Vietnamese" (unfiltered stays "Horizon Blog", `feeds.mjs:189`)
- Feed channel description: the site description followed by " English blogs only." / " Vietnamese blogs only." ("blogs", not "posts", per `design-system/MASTER.md:94-108`)
- Head alternate link titles: "Horizon RSS Feed - English", "Horizon RSS Feed - Vietnamese"

## Accessibility and Responsive
- `lang` on the article changes screen-reader pronunciation for the title, metadata and body; interface text outside the article stays English.
- No visual change; nothing to check at 320-1440 px beyond the reader page rendering as before. A human checks with a screen reader (VoiceOver) that a Vietnamese post is read with a Vietnamese voice while the navbar stays English, and that `og:locale` is right in a link-preview debugger for one `vi` and one `en` post.

## Acceptance Criteria
- [ ] AC1 — The reader page's `<article>` carries `lang` equal to the post language, in the app and in the gateway fallback; no `lang` when the language is `null`; `<html lang>` stays `en`.
- [ ] AC2 — Article pages declare `og:locale` `vi_VN` or `en_US` from the post language; `null` and every other page keep `en_US`.
- [ ] AC3 — The article `BlogPosting` has `inLanguage` equal to the post language, omitted when `null`.
- [ ] AC4 — `/feed.xml?lang=vi|en` lists only that language's published posts (backend filter plus local guard), declares the language, title and self link; an empty language feed is a valid 200 feed.
- [ ] AC5 — Any other `lang` value is a 404 with no backend request; `/feed.xml` without `lang` is unchanged except per-item `dc:language`.
- [ ] AC6 — Every page's head links the two language feeds with `hreflang`.
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass; a screen-reader and link-preview check by the owner.

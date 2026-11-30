# Spec: E3-FE-01 — Import from a link or a Markdown file, "First published at {host}", canonical to the original

## Metadata
- Epic / Bundle: E3 / B3-FE-1 `import-ui` (wave 1, alone; merges first in E3 FE: B3-FE-4 merges after it because both edit the editor and `scripts/seo`)
- Type: brownfield
- Base: `epic-horizon-e3` @ `06e9109` (E0 + E1 code, E2 plans; E2 FE code is built in parallel)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E3-BE-01 (`POST /posts/import/url {url}` and `POST /posts/import/markdown` multipart `file` + optional `original_url` -> 201 `{data: {post: PostData, images: [{source_url, status: imported|skipped, reason, media_id}]}}`; 400/401/403/413/415/422/429; per-user burst 5, 1 token / 6 min shared by both routes; whole request under a 25 s server deadline), E3-BE-02 (`PostData.original_url`, nullable)

## Goal
A writer brings an article they already published elsewhere into Horizon: paste a link or pick a `.md` file, confirm they wrote it, wait while the backend fetches it, and land in the editor on a new **draft** with a short report of any images that could not be brought over. Once published, the post says "First published at dev.to" with a link to the original, and the SEO gateway points `<link rel="canonical">` at the original so search engines credit it.

## Decisions
- **Entry points:** route `/blog-editor/import` (lazy, `ProtectedRoute requiredPermission="content:manage:own"`, like `/blog-editor/publish`, `src/Routes.tsx:77-84`). Linked from the editor header only when there is no draft yet (`src/features/editor/pages/BlogEditorPage.tsx:195-212`, `hasExistingDraft`) and from the profile header next to "Write a blog" (`src/features/profile/components/ProfileHeaderCard.tsx:163-174`). The gateway already treats `/blog-editor/*` as private (`scripts/seo/urls.mjs:186-194`); a test pins it.
- **Form:** two tabs (Chakra `Tabs`, the `ProfilePostsSection` precedent): "From a link" (URL `Input`) and "From a Markdown file" (`input[type=file]` accepting `.md,.markdown,.txt` + optional "Original address" `Input`). A required `Checkbox` "I wrote this article and may republish it here" (FE-only, E3-BE-01 Open Question 1); Import stays disabled until it is ticked.
- **Client checks before any request** (the server re-checks): link must parse with `URL`, protocol `http:`/`https:`, no user name or password, port empty/80/443, length <= 2048. File: extension `.md`/`.markdown`/`.txt`, size <= 1 MiB, non-empty. Optional original address: same link rules, else the field shows its error. These mirror E3-BE-01's 400 messages; the server's message is still shown when it answers 400/413/415.
- **Request:** link import is JSON with `timeoutMs: 35_000` (the default 10 s deadline, `src/core/services/request-deadline.ts:20`, would abort a request the server may run for 25 s); file import is `FormData`, which already gets the 60 s upload deadline (`:28`, `src/core/services/api.service.ts:123-133`). Each request carries an `AbortController` signal (`api.service.ts:133`).
- **Progress:** the backend answers once (no progress events). The page shows an indeterminate `LoadingIndicator` with staged, honest copy driven by elapsed time ("Fetching the page" then after 5 s "Bringing the images over" then after 20 s "Almost done; large articles take up to 30 seconds") and a "Stop waiting" button. Stop aborts the request locally only: the copy says the draft may still be created and lists where to find it (profile drafts). **Never auto-retry** an import: it is a non-idempotent POST with one token per 6 minutes.
- **Result:** on 201 the page navigates to `/blog-editor?id={post.id}` with router state `{ authorizedEdit: true, importReport }`. No `blog` is passed: with an id and no router post the editor fetches the saved draft itself and checks ownership and `authorizedEdit` (`src/features/editor/hooks/useBlogPost.ts:42-47,58-60` and the checks that follow), so it never edits a copy older than the server's. The editor shows `ImportReportNotice` in the workspace `banner` slot (`BlogEditorPage.tsx:224-245`): "Imported as a draft from {host}" plus, when any image was skipped, a list of up to 20 skipped images with a reason sentence each and the hint to upload them again. Dismiss hides it in component state only (no history rewrite, which would re-run the editor's load); the report lives in that history entry's state and is not stored anywhere else.
- **Never execute imported HTML:** the FE never renders the source page; the draft is Markdown produced by the backend's sanitiser (E3-BE-01 D4-D5) and is rendered by Crepe like any draft. `source_url` values in the report are shown as escaped text (React text nodes), never as links or images (they may point at blocked or internal hosts). A guard test fails if `src/features/import` uses `dangerouslySetInnerHTML` or `innerHTML`.
- **"First published at {host}":** `src/core/types/blog.types.ts:100-121` `PublicPostRecord` gains `original_url?: string | null` (`BlogArchivePost` is the same type, `src/features/blog/blog.types.ts:8`). A pure `originalSourceFrom(value)` returns `{ href, host }` only when the value parses as an absolute `http:`/`https:` URL without user info, <= 2048 characters; `host` is `URL.hostname` without a leading `www.` (an IDN stays in punycode, which keeps look-alike hosts visible). Anything else returns `null` and nothing renders (never trust the stored value; the S3 CHECK is only `^https?://`).
- **Where it renders:** a `Text recipe="metadata"` line in `BlogReaderFrame`'s metadata stack after the tags and before `helperSection` (`src/features/blog/components/BlogReaderFrame.tsx:331-411`), on the public reader and the owner's preview (`ProfileBlogDetailPage` uses the same frame). A new reader element `'source'` maps to `metadata` explicitly in `readerSlotFor` (`src/design-system/patterns/reader/reader.logic.ts:376-411`).
- **rel decision:** the link is `rel="nofollow noopener noreferrer"` with `target="_blank"`, the design system's convention for external links (`src/design-system/components/actions/link.logic.ts:50-77`). `nofollow` because the address is writer-supplied and ownership is only self-declared (the checkbox), so the site should not vouch for it; the canonical tag already tells search engines which copy is the original. `noopener` stops the opened page reaching `window.opener`; `noreferrer` keeps the reader's Horizon URL out of the other site's logs. `ActionLink` cannot carry it: for an external `href` it sets `rel="noopener noreferrer"` itself and does not accept `rel` (`link.logic.ts:76-77`, `ActionLink.tsx:25-30`), so the line uses a Chakra `Link` with the reader link token (`componentTokens.reader.link`, as "View archive" does, `BlogReaderFrame.tsx:364-385`).
- **Gateway canonical:** `scripts/seo/backend.mjs:78-114` `normalizePost` carries `originalUrl` only after the same validation, through the same helper: `originalSourceFrom` lives in `src/core/utils/original-source.mjs`, plain ESM the gateway imports the way it imports `public-post-code.mjs` (`scripts/seo/urls.mjs:2-7`). `createPageMetadata` (`scripts/seo/metadata.mjs:52-80`) gains `canonicalOverride`: when set it becomes `<link rel="canonical">` (escaped by `escapeHtml`, `metadata.mjs:9-15,318-319`) while `og:url` (`:337`) and JSON-LD `url`/`mainEntityOfPage` (`:210-211`) keep the Horizon URL (shares and structured data point at the copy people are reading). `renderArticle` (`scripts/seo/render.mjs:152-173`) adds `<p>First published at <a href rel="nofollow noopener noreferrer">{host}</a>.</p>` in the header, escaped. Invalid stored values: no override, no line.
- **Sitemap:** imported posts stay in the sitemap (summaries carry no `original_url`, so the gateway cannot tell; a page whose canonical points elsewhere in the sitemap is a soft signal search engines resolve by following the canonical). Open Question.

## Constraints
- No backend change; no new dependency.
- Release: B3-FE-1 reaches production only after B3-BE-1 (and the B3-BE-2 migration 000028 and B3-BE-4 guard it depends on) are deployed. Against an older backend the import routes answer 404 and the page shows its generic error; `original_url` is absent, so no line and no override render.
- Design system: `Tabs` per the profile precedent, `Field`, `Input`, `Checkbox`, `Button`, `ActionLink`, `LoadingIndicator`, `FeedbackSurface`, `ErrorState`, `Surface`; Dawn: `Reveal` for the report notice, `StateHandoff` between form and waiting, both under `useMotionPolicy`. Every new file gets a ledger row; `yarn coverage:design-system` stays clean.
- Interface copy in English. Never run Prettier over `scripts/seo`.

## Non-Goals
- Importing tags, comments or series; editing or clearing `original_url` after import (E3-BE-01 OQ4); a progress stream; bulk import; drag-and-drop of several files; showing the original page in a frame.

## States
| State | Behaviour |
|---|---|
| Guest / member without `content:manage:own` | `ProtectedRoute` redirects to `/login` / permission state; entry links hidden |
| Idle | Form; Import disabled until a valid input and the checkbox |
| Client refusal | Field error (`aria-invalid` via `Field`), no request |
| Waiting | Indeterminate indicator, staged copy, "Stop waiting"; inputs disabled |
| Aborted (Stop waiting / unmount) | Notice: the draft may still appear in your drafts; form back; no retry |
| 201, all images imported | Editor with "Imported as a draft from {host}" |
| 201, some images skipped | Editor notice lists skipped images and reasons |
| 400 / 413 / 415 | Server message under the relevant field |
| 422 | "We couldn't import this address." / "Nothing to import was found." / "This page is too large to import." (server text shown) |
| 429 | "You can import again in {n} minutes." from `retryAfterMs` (`api.service.ts:11-27`), Import disabled until then (countdown, min 1 s) |
| 401 | Session flow signs out; page redirects through `ProtectedRoute` |
| 403 | `PermissionState` |
| Timeout (status 0) / offline | "The import took too long to answer. Check your drafts before trying again." |
| Reader, valid `original_url` | "First published at {host}" line |
| Reader, null or invalid | Nothing |

## Proposed Copy
- Page: eyebrow "Writing studio", h1 "Import a post", lead "Bring in an article you already published. It arrives as a draft you can edit before anything goes live."
- Tabs: "From a link", "From a Markdown file".
- Link field: label "Article address", hint "Medium, dev.to, Viblo, Substack or your own blog. Pages that need JavaScript to show text may come in empty."
- File field: label "Markdown file", hint ".md, .markdown or .txt, up to 1 MB." Original address: label "Where it was first published (optional)", hint "Readers see this host, and search engines are pointed to it."
- Checkbox: "I wrote this article and may republish it here."
- Button: "Import", busy "Importing"; "Stop waiting".
- Waiting: "Fetching the page" / "Bringing the images over" / "Almost done. Large articles take up to 30 seconds."
- Aborted: "Stopped waiting. If the import had already finished, the draft is in your profile under Drafts."
- Client errors: "Enter a full address starting with https://." / "Addresses with a user name or password can't be imported." / "Only the standard web ports can be used." / "This address is too long." / "Choose a .md, .markdown or .txt file." / "This file is {n} MB. Files can be up to 1 MB." / "This file is empty."
- Rate limit: "You can import again in {n} minutes." (`1 minute`, seconds under a minute).
- Timeout: "The import took too long to answer. Check your drafts before trying again."
- Editor notice: headline "Imported as a draft from {host}" (file: "Imported as a draft from {file name}"); detail when skipped: "{n} images couldn't be brought over. Upload them again where they belong:"; reasons: blocked "the address isn't allowed", fetch_failed "it couldn't be downloaded", too_large "it is larger than 10 MB", unsupported_type "it isn't a JPEG, PNG, WebP or GIF", decode_failed "the file is damaged", limit_reached "only 20 images are imported", time_budget "the import ran out of time", not_absolute / unsupported_scheme "the address isn't a web address", storage_unavailable "storage was unavailable"; unknown reason "it couldn't be imported". Dismiss: "Dismiss".
- Reader line: "First published at {host}".

## Accessibility and Responsive
- Labels on every control; the checkbox is a real `input`; errors are announced by `Field`.
- Waiting copy lives in a mounted polite status region; focus moves to "Stop waiting" when waiting starts and back to Import after an error.
- The editor notice is a `region` with a heading; the list is a `ul`; source addresses wrap (`overflowWrap: anywhere`).
- Reader line: one link whose name is the host; not colour-only.
- A human checks by eye: import page at 320, 768, 1440 px; both tabs; light and dark; reduced motion (no staged animation, text still changes); the editor notice with 20 skipped images at 320 px; the reader line at 320 px under long tag lists; VoiceOver hears the waiting stages once each.

## Acceptance Criteria
- [ ] AC1 — Client validation of link, file and original address per Decisions; no request when invalid; checkbox required.
- [ ] AC2 — Link import sends `{url}` with a 35 s deadline and an abort signal; file import sends `file` and `original_url` only when given; neither retries automatically.
- [ ] AC3 — Waiting stages, Stop waiting (abort, notice, no retry), and every state in the table incl. 400/413/415/422/429/401/403/timeout.
- [ ] AC4 — On 201 the editor opens the new draft and shows the report; skipped images listed with reason sentences; source addresses rendered as text only; no `innerHTML` in the feature (guard test).
- [ ] AC5 — Reader shows "First published at {host}" only for a valid http(s) `original_url`, with `rel="nofollow noopener noreferrer"`; nothing for null, `javascript:`, relative, user-info or overlong values.
- [ ] AC6 — Gateway: valid `original_url` -> `<link rel="canonical" href="{original}">` escaped, `og:url` and JSON-LD stay on Horizon, header line in the fallback HTML; invalid -> Horizon canonical, no line. `/blog-editor/import` is private.
- [ ] AC7 — States, keyboard, names, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC8 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

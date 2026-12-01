# Domain Guide

Use this guide for blog, auth, API, profile, CV/about content, editor, media, and markdown behavior.

## Blog Rules

- Valid product statuses are `draft` and `published`.
- `archived` exists as a legacy type value; do not add new archived behavior without backend support.
- Published posts are public.
- Draft posts are only visible to the owner.
- Only authenticated owners may edit or delete their drafts/posts.
- Use backend-provided slugs/ids; do not generate client slugs as source of truth.
- Tags are freeform and backend-ordered; avoid duplicate tags but do not normalize or re-sort returned tags.
- Reading time and excerpts derive from markdown.

## Content Model

- Markdown is the canonical content format.
- Use `content_markdown` for rendering and summaries.
- `content_json` may exist in API responses for legacy compatibility.
- Lexical JSON is deprecated; avoid extending Lexical helpers for new behavior.
- `MarkdownReader.tsx` is the primary public read-only blog renderer.
- `MilkdownReader.tsx` remains legacy and should not become the default public reader.

## Editor

- Editor config lives in `src/config/editor.config.ts`.
- Crepe config lives in `src/config/crepe.config.ts`.
- Post images (file picker only): JPEG, PNG, WebP, GIF, up to 10 MB, one validator in `src/features/media/media.upload.ts` driven by `CREPE_CONFIG.upload`. GIF and animated WebP have no resized variants and render from the original URL. Avatars stay JPEG/PNG, 5 MB (`profile.types.ts`).
- Wiki links, hashtags, code blocks, lists, headings, tables, and image support are configured features.
- Prefer extending Crepe's code-block preview pipeline for diagram features such as Mermaid.
- Keep diagram content in raw fenced markdown, for example fenced `mermaid` blocks.
- Do not persist rendered SVG or HTML for diagrams.
- Reuse the read-only Crepe path for preview and public reader surfaces when possible.
- Mermaid HTML labels such as `<br/>` inside node text are valid and should be preserved.
- When debugging Mermaid labels, verify populated `foreignObject` children in the rendered DOM.

### Embeds (`youtube`, `link-card`)

- Embeds are fenced code blocks in the Markdown, written through the editor's code-block node (no schema change). `youtube` holds one canonical watch URL; `link-card` holds one line of JSON with the keys `url`, `title`, `description`, `image_url`, `site_name`.
- All validation lives in `src/core/utils/embed-blocks.mjs`, shared by the app and the SEO gateway, and runs again on every render: YouTube hosts are an exact allow-list, ids are 11 safe characters, URLs are http(s) with no user info or port, card images are https only, and card text is plain text capped at 200/300/100 characters.
- Crepe sanitizes every preview with DOMPurify (iframes and `target`, `referrerpolicy`, `sandbox`, `allow` are stripped), so `applyPreview` receives only an inert slot and the real element is mounted into it afterwards (`mountEmbedWhenReady`), like Mermaid's SVG.
- Renderers (`src/components/editor/embeds.ts`) build DOM only: no `innerHTML`, no string previews. An iframe exists only for a valid YouTube block, always on `www.youtube-nocookie.com`, with the sandbox, allow, referrerpolicy and lazy-loading attributes fixed in that file. Nothing else becomes an iframe.
- The slash-menu "Embed a link" dialog calls `POST /link-previews` for non-YouTube addresses; a failed preview never blocks writing and always offers a plain link. A 429 or 503 waits for `Retry-After`.
- The SEO gateway renders embeds as plain links (no iframe, no third-party image); an invalid block stays escaped code. Its CSP adds only `frame-src https://www.youtube-nocookie.com`.

## API Integration

- Runtime base URL is chosen by `getRuntimeConfig()`.
- `BE_HOST` overrides backend host.
- `BE_MCP_URL` sets the Writer MCP address shown on the AI agent connections page (the `BE_` prefix is what `vite.config.ts` exposes to the client). With none set, localhost development falls back to `http://127.0.0.1:8090/mcp`; elsewhere the page says the address is not configured yet.
- Local development currently targets `https://blog-api.connortran.io.vn` unless configured otherwise.
- `apiService` uses JSON by default, handles FormData uploads, parses JSON bodies, handles 204, and throws `ApiError` on non-2xx responses.
- `apiService` reads the access token from the in-memory store, includes browser credentials, and retries an original request at most once after coordinated refresh.
- `401` may enter the refresh flow; `403` is Authorization denial and must not refresh, clear auth, or silently retry as guest.

## Observed Endpoints

- Auth: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/providers/google/start`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/resend-verification`.
- Users: `POST /users`, `GET /users/me`, `PATCH /users/me`, avatar upload/delete endpoints.
- Posts: `GET /posts`, `GET /posts/:id`, `POST /posts`, `PUT /posts/:id`, `PATCH /posts/:id`, `DELETE /posts/:id`, `GET /posts/search`, `GET /users/me/posts`.
- Authors: `GET /users/:id/public-profile`, `GET /users/:id/posts`.
- Topics: `GET /topics` (visible topics with `post_count`, busiest first), `GET /topics/{slug}` (name, description, `hidden`, `post_count`, `top_authors`; 404 for an unknown slug), and `topic=<slug>` on `/posts` and `/posts/summaries` (an empty `topic=` means no filter and must never be sent). The two topic routes share one rate limit per client IP, so the SEO gateway caches them. Every post and post summary carries `topic` (`{ id, slug, name }` or `null`) and `language` (`'en'`, `'vi'` or `null`); both can be null for a published post, and the app maps anything malformed to `null`.
- Language order: a signed-in reader's `both | en | vi` choice, set in onboarding and in the profile's reading preferences and kept on the account (see Onboarding and account preferences); the browser mirrors it in `localStorage` key `horizon_blog_language_priority` (read and written inside `try/catch`) so a reload has it before the account loads. Guests have no language order and no control for one: they always read `both` (newest first, every language), and a value left in storage by an earlier session is reset. It is sent as `language_priority` only when it is `en` or `vi`, on Home's latest list, `/blog` (summaries and search), tag and topic pages and related posts; never on Most read, the author archive or owner lists. The backend orders the list and echoes the applied `language_priority`; the frontend never re-sorts and draws the divider from the echo and each post's `language` (`null` counts as another language).
- Navbar search: `GET /search?q=&limit=5&language_priority=` returns `posts` (`data`, `total`), `authors` and `topics`, every group always present. It has its own rate limit per client IP (burst 20, then 1 per second), so the client debounces and aborts. Matching is exact on diacritics; the query is sent as typed (trimmed) and never accent-folded.
- Authorization admin: `GET /admin/users`, `PATCH /admin/users/:user_id/role`.
- Topic admin (`taxonomy:manage`): `GET /admin/topics`, `POST /admin/topics`, `PATCH /admin/topics/:id`. The slug is set only on create and never sent on PATCH; there is no delete, topics are hidden instead.
- Media/images: `POST /images/upload` and media endpoints in `src/features/media/media.api.ts`.
- Follow: `GET`/`POST`/`DELETE /users/:id/follow` answer `{ data: { user_id, following, follower_count } }`; POST and DELETE are idempotent and share one rate limit per client IP (burst 10, one token per 3 s; 429 with `Retry-After`). `GET /users/:id/public-profile` carries `follower_count`; there are no follower or following lists. One `followStore` per page holds the state per author so every Follow button for that author agrees: it flips at once, takes the server's answer, restores the previous state on failure (429 disables the button for `Retry-After`, 3 s by default), sends one GET per author and none for a guest, and never follows automatically after sign-in (a guest's button is a link to `/login` carrying the full return path). No button for your own id. A follow or unfollow drops the cached public profile.
- Feeds (E2-FE-06): `GET /feed/for-you` and `GET /feed/following` need a signed-in reader (guests get 401, an unknown reader 404) and answer the summaries envelope plus `feed` and `personalized` (For you; false means no visible interests and the list equals Latest) or `has_follows` (Following; false means the reader follows nobody, true with no data means nothing new). They take only `page`, `limit` and `language_priority`, and order by `created_at`. Unlike E1, `language_priority` is always sent on a feed, `both` included, because omitting it means the account's saved preference. Tabs show only for `status === 'authenticated'`, live in `?feed=for-you|following` (Latest has none), and an invalid or guest value is removed with replace before any request. On `/blog` a personal tab removes `q`, `tags`, `topic`, `language`, `sort` and `page` and hides the filter toolbar and the Series shelf. A personalised For you has no single language boundary, so it draws no divider; Following and an unpersonalised For you use the E1 divider. A 401 keeps the tab and shows a sign-in prompt in the panel ("Sign in again to see this list.", link to `/login` with `from` = path + query); `useFeedTab` latches the ended session so the guest rule does not strip `feed` under it. The list is keyed by viewer and dropped whenever nothing is asked, so one reader never sees another's list; `page` is clamped to 1..1000000. Code: `src/features/feed/`.
- Author block at the end of a post (`PostAuthorBlock`): two requests after the article loads, `GET /users/:id/public-profile` (bio, portrait, `follower_count`) and the author's first summaries page (`GET /posts/summaries?user_id=`, three rows, the current post dropped, two kept); either failing degrades the block, never the article.
- Public author links render as `/authors/{name-slug}-{code}`; the code is a reversible encoding of the numeric user id (`toPublicAuthorPath`), so the URL alone identifies the author while the backend keeps resolving public author data by id.

## Auth

- Access tokens live only in `AccessTokenStore` memory. Do not add localStorage, sessionStorage, IndexedDB, URL, or analytics persistence.
- The backend owns the opaque refresh token in a host-only HttpOnly cookie; frontend code never reads, copies, logs, or deletes it directly.
- Auth bootstrap starts loading, coordinates `POST /auth/refresh`, then loads `/users/me`; public pages settle signed out when no session exists.
- Same-context refresh is single-flight. Same-origin tabs coordinate strict rotation through Web Locks and BroadcastChannel and share only ephemeral access/logout state.
- Login installs the returned `access_token` in memory. Registration creates a pending local account and never installs an access token or refresh session.
- Google OpenID returns to `/login/callback` without Horizon credentials; the callback waits for normal cookie-backed session restoration.
- Register sends `name`, `email`, and `password` to `POST /users`, then directs the user to `/verify-email`. Verification credentials are removed from the URL before the API request completes and are never persisted.
- Logout calls the server and clears memory in `finally`; network failure means local sign-out is certain but server revocation is not.
- The legacy `horizon_blog_token` key is removed during bootstrap and is never exchanged for a long-lived session.
- Forgot/reset password use the corresponding auth endpoints.
- Reset token should stay in page state only.

## Authorization

- The backend is authoritative. Frontend permission checks only gate routes and controls for a clearer experience.
- Private login, registration, refresh, and `/users/me` data may include `authorization: { role, permissions }`; public user/profile DTOs must not expose it.
- Supported roles are fixed: `member`, `author`, and `admin`. Unknown or missing authorization data denies protected UI capabilities by default.
- Canonical permissions are `profile:manage:self`, `comments:participate`, `content:manage:own`, `analytics:read:own`, `comments:moderate:own`, `content:manage:any`, `taxonomy:manage`, and `roles:assign`.
- Do not derive permissions from JWT claims. A role change takes effect when the backend resolves the current principal on the next protected request.
- Editor and analytics routes require their matching permissions. `/admin/access` requires `roles:assign`.
- A protected `403` keeps the user signed in. In the editor it also stops backend autosave, preserves a local draft, refreshes `/users/me`, and shows persistent access-loss guidance.
- Comment actions continue to use backend-projected capability flags such as `can_edit`, `can_remove`, and `can_manage_comments`; do not duplicate comment ownership rules in the frontend.

## Onboarding and account preferences

- Profile (`GET`/`PATCH /users/me`) carries `preferred_language` (`both|en|vi`, never null), `theme` (`light|dark|null`), `onboarded_at` (null until onboarding is finished or skipped; the key is absent on an older backend, which the app reads as `undefined` and never opens onboarding for) and `topics_of_interest`. `PATCH` also takes `topic_slugs` (replaces the set, at most 10 visible topics) and `complete_onboarding: true`. Send `name` only when the reader changed it. Never send `''` or a null theme, or a value outside `both/en/vi` and `light/dark`.
- `OnboardingGate` (`src/features/onboarding`) opens a skippable three-step dialog (name/avatar/bio; topics and language order; theme) over the current page once, for an authenticated account with `onboarded_at: null`, except on `/login`, `/login/callback`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/oauth/authorize` and the editor. Continue saves that step's changed fields; Skip this step saves nothing; Finish sends `theme` + `complete_onboarding`; closing sends `complete_onboarding` only (the language order is saved by step 2 or not at all). A failed skip closes the dialog for the page session and it reopens on the next load.
- `AccountPreferencesProvider` (`src/context/AccountPreferencesContext.tsx`) sync table:
  - Sign-in with `onboarded_at` set: the browser takes the account language and, when not null, the account theme (null keeps the browser's colour mode, which is light/dark only). Applied once per user id, on the first user object that carries the profile fields; never again on `refreshUserProfile`.
  - Sign-in with `onboarded_at` null: nothing applied (the account `both` is a default, not a choice).
  - A signed-in reader's header theme change updates the browser at once and PATCHes that one field; a failed PATCH keeps the browser value and toasts "Saved in this browser only" (a 401 is left to the session flow). A guest's theme stays in the browser. Storage events from another tab never PATCH.
- The language order is changed only in onboarding step 2 and the profile's "Reading preferences"; the header, the account menu and the mobile menu have no control for it, and guests have none at all.
- Hidden topics are never offered as interests (`GET /topics` omits them); a `400` on `topic_slugs` refetches the list (`getPublicTopics({ fresh: true })`) and unchecks the missing ones.

## Notifications

- Endpoints: `GET /notifications?limit&before` (grouped, newest first, cursor `pagination.next_before`, a group's `id` is its newest member), `GET /notifications/unread-count` (`{ data: { unread_count } }`, 0-100 where 100 means "100 or more"; limited per user to a burst of 10 then one request every 10 s), `POST /notifications/:id/read`, `POST /notifications/read-all` (`up_to_id` optional). Kinds: `post_published`, `new_follower`, `post_comment`, `comment_reply`; an unknown kind is dropped. Rows whose follow was undone, or whose comment or post was removed, are already hidden by the backend.
- Poller (`NotificationCountProvider`, one per tab): only while signed in and the tab is visible (Page Visibility API); never for guests. First request on sign-in, then 60 s after each answer. Hiding the tab aborts the request and stops the timer; coming back polls at once only when a full wait has passed since the last request or answer, else after the remainder. An answer that was in flight across a local mark is dropped and asked again after 10 s. A 429 waits `max(60 s, Retry-After)`, other failures 60 s, 120 s, 240 s up to 10 min; both keep the last badge value and show nothing. A 401 backs off like any failure (the session flow's sign-out stops the poller). Sign-out or another viewer zeroes the count and aborts everything, the same reset the follow store makes.
- Mark read never requests the count: opening an unread item lowers it locally (never below 0, never from 100), Mark all as read sets 0; the next poll corrects either. Mark all sends `up_to_id` of the newest loaded item.
- Display groups are one per type + post + UTC day: the page merges groups the server left apart (another page, replies to different comments of one post). Opening a merged item marks each of its unread groups. A merged row shows the larger of the groups' actor counts (not a sum, which could count one person twice, since overlap is only known for the loaded actors). A post type whose post is gone is never merged and is plain text. Mark all as read is always bounded: `up_to_id` is the highest group id of the first page response (skipped kinds included), and the button is off when there is none. Post links use `toPublicPostPath` (comment types add `#comments`), the new-follower link uses `toPublicAuthorPath` for the first actor; an id a helper refuses leaves the item without that link.
- Header layout: signed-in readers have the bell (a link to `/notifications`) from `sm` (681 px), after Write and before the account menu; guests see no bell. Below `sm` the menu button is named "Open menu, {n} unread notifications" with a dot and the mobile menu lists "Notifications ({n})" first. Badge: nothing for 0, the number to 99, "99+" for 100. A polite live region announces only a rise.

## Comment Removal

- Whoever manages the discussion (the post author) sees Remove on every visible comment (`can_remove`, `discussion.can_manage_comments`); the backend keeps `can_edit` for a comment's own author, so a removable comment the viewer cannot edit is moderation and gets its own confirmation copy (`removalKind`).
- `DELETE /posts/{id}/comments/{comment_id}` answers 200 `{ id, is_removed, retain_tombstone }`. A comment with visible replies stays as a tombstone and is still counted, so the count drops only when `retain_tombstone` is false. 409 means already removed (shown as removed), 404 reloads the first page, 403 and 429 keep the dialog open with their own message (429 uses `Retry-After`).
- Publish now lands on `/blog-editor/published?id=` rather than the public post; scheduling still returns to the profile.
- Cover: `PUT /posts/{id}/cover` with `{ "media_id": <id> | null }` (the key is always sent; `null` resets to the first image) chooses one of the post's own media. Post records carry `cover_media_id`, summaries carry the chosen cover in `cover_image`. Cards, the publish preview (`coverReferenceFor`) and the SEO gateway's social image follow `cover_media_id`; the reading page keeps lifting the first image of the body. 404 `Media not found` means the image is no longer in the post (the picker drops it); 404 `Post not found` takes the page's load-failure path; 429 is waited out from `Retry-After`.
- AI suggestions: `POST /posts/{id}/suggestions` (no body, owner only) returns `{ data: { tags: [{ name, existing }], description } }`; it is opt-in (button click only, the data note names OpenRouter, the title, tags and up to 4,000 characters), uses a 25 s deadline and abort, and sends nothing but the post id. Model output is text only: tag names pass the tag field's rules (lower case, at most 32 characters, no repeats) and the description has Markdown and HTML syntax characters removed (no backslash escaping). Each accepted tag or description saves the draft once and reloads the post (the panel is not shown for a published post); the description becomes the first paragraph after a lifted cover and its caption. 503 without `Retry-After` means the feature is off (one plain line, no toast); 503 with `Retry-After` is busy and is waited out like a 429 (the control stays); 429 is waited out from `Retry-After`, 502 and network failures offer Try again, 404 `Post not found` takes the page's load-failure path.

## AI Agent Connections

- Connections belong to the signed-in user: `GET /users/me/mcp-connections` (at most 100, newest use first) and `DELETE /users/me/mcp-connections/{client_id}` (204; 404 means already disconnected and is treated as done, with a refetch). Any role may connect; an MCP token cannot manage connections (403 "Manage AI connections from the Horizon website").
- Disconnecting revokes that app's access for this user: it stops working right away, drafts and posts it wrote stay, and connecting again needs a new approval. The list is never edited locally; it is refetched.
- `client_name` and `redirect_host` are chosen by the app's registrant: render them as text only, with "via {host}" beside the name.

## Import and Original Source

- An import creates a draft of the caller; nothing is published. `POST /posts/import/url` takes JSON `{url}`; `POST /posts/import/markdown` takes multipart `file` and, only when given, `original_url`. Both answer 201 `{data: {post, images: [{source_url, status: imported|skipped, reason, media_id}]}}`. One per-user bucket (burst 5, one more every 6 minutes) serves both routes.
- The page branches on status and headers, never on message text: a 400 on the link route and 413/415 show the server's sentence under the field, while a 400 on the file route (it covers a missing file, a file that is not UTF-8 and a non-public `original_url`) shows it at form level; 422 (a uniform "could not import", it never says why) shows it as the page error, 429 and 503 wait out `Retry-After` (button and Enter alike), 401 is left to the session flow, 403 is a permission state, status 0, a network cut, 502, 504 and a 201 the client cannot read all say the import took too long and to check drafts (the draft may exist), never to try again at once. An import is never retried, and the link import runs with a 35 s deadline (the server may work for 25 s).
- The "I wrote this article" checkbox is front-end only. Stop waiting aborts the request locally; the draft may still exist.
- Everything the server returns about an import is untrusted: the editor loads the new draft through the normal post load (router state carries only `authorizedEdit` and a validated report, never the post), the report lists source addresses as text only, and `src/features/import` must not use `innerHTML` or `dangerouslySetInnerHTML` (a guard test).
- `original_url` is writer-supplied. It is shown only through `originalSourceFrom` (`src/core/utils/original-source.mjs`): an absolute http(s) address, no user info, at most 2048 characters, the host without `www.`. The reader links it with `rel="nofollow noopener noreferrer"`; the SEO gateway applies the same rule, points `<link rel="canonical">` at it and keeps `og:url` and the JSON-LD on Horizon, and writes the same "First published at" line into the fallback HTML. An invalid value means no line and the Horizon canonical. Imported posts stay in the sitemap.

## Navbar Search

- Rules live in `src/features/search/search.logic.ts` and `useSiteSearch.ts`: trim, request from 2 characters, cap at 100, 300 ms debounce, one request in flight (the previous one is aborted and an older answer is never applied), no request for blank text or the literal `undefined` or `null` (the backend answers 400), no automatic retry after a 429 or a failure. An aborted request is not an error and is never logged.
- `language_priority` is the reader's stored order, sent only for `en` or `vi`; it orders the blogs group only.
- Enter goes to `/blog?q=` (the full, paginated blog search) for any non-empty query, including one character. A result link uses the shared path helpers (`toPublicPostPath`, `toPublicAuthorPath`, `toPublicTopicPath`); a row whose link cannot be built is dropped. Authors show only name, avatar and blog count.
- The panel is a popover from `sm` and sits at the top of the mobile menu below it. It uses plain link lists, not an ARIA combobox; ArrowDown/ArrowUp move focus across the links, and the live region announces once per settled query.

## Content Pages

- CV/resume: user-provided resume text/PDF is source of truth. Improve wording but do not invent employers, dates, responsibilities, metrics, or outcomes.
- About page: frame Horizon around curiosity, useful notes, and endless learning. Avoid manifesto, defensive, or overly corporate language unless requested.

## Post Language Declaration

- The interface stays English, so `<html lang>` stays `en` on every page. The language of a post is declared where the post is: `lang` on the reader `article` (`ReaderFrame` `lang`, app) and on the gateway `article` and list items, only when the post language is `en` or `vi`.
- A post with `language: null` (not classified yet, or classification failed) declares nothing: no `lang`, no `og:locale` override (the site default `en_US` stays), no `inLanguage` in the `BlogPosting` JSON-LD, and it still appears in the default feed. Never render "null" or "unknown" for it.
- The SEO gateway sets `og:locale` from `OG_LOCALE_BY_LANGUAGE` (`en_US`, `vi_VN`) and `BlogPosting.inLanguage` from the post language on article pages only.
- `/feed.xml?lang=en|vi` lists only posts of that language (the gateway sends `language=` to `/posts` and also drops any other item itself); any other `lang` value (empty, upper case, repeated, unknown) is a 404 that never reaches the backend. `/feed.xml` without `lang` is the full feed. Every item with a known language carries `dc:language`. Every page head links both language feeds with `hreflang`.

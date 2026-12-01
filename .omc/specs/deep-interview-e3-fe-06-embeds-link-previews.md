# Spec: E3-FE-06 — YouTube embeds and link-preview cards in the editor and the reader

## Metadata
- Epic / Bundle: E3 / B3-FE-4 `embeds` (wave 1, alone; **merges after B3-FE-1**: both edit the editor page and `scripts/seo`)
- Type: brownfield
- Base: `epic-horizon-e3` @ `06e9109` (E0 + E1 code, E2 plans; E2 FE code is built in parallel)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E3-BE-06 (`POST /link-previews {"url"}` -> 200 `{data: {url, title, description, image_url, site_name}}` (`url` final after redirects; `title`/`description`/`image_url` may be null; `site_name` never empty; text already plain and capped 200/300/100); 400 with the reason; 401; 403; 413; 422 `No preview is available for this link` for every fetch failure; 429 with `Retry-After` (per user burst 20, 1 token / 3 s); nothing stored server-side; readers never call it). YouTube embeds need no backend.

## Goal
While writing, an author can turn a link into a YouTube video or into a preview card (title, description, image, site). Readers see the video in a locked-down, privacy-enhanced player and the card as a link with a small image. Everything is stored in the post's Markdown, so no schema change is needed, nothing is fetched at reading time except the video player and the card image, and anything that is not a valid YouTube address never becomes an iframe.

## Decisions
### Storage (no schema change)
- Markdown is the canonical content and the only thing the reader renders (`docs/agent-guides/domain.md:18-20`; the reader is a read-only Crepe over `content_markdown`, `src/features/blog/components/BlogReaderFrame.tsx:456-468`). E3-BE-06 OQ2 suggests keeping card fields in `content_json`; that would never reach the reader, so the card data lives in the Markdown instead (reported as a deviation).
- Two fenced code blocks, the mechanism Crepe already renders with a preview (Mermaid uses it, `src/components/editor/mermaid.ts:386-447`):

  ````
  ```youtube
  https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42
  ```

  ```link-card
  {"url":"https://dev.to/someone/a-post","title":"A post","description":"Short summary.","image_url":"https://media.dev.to/cover.png","site_name":"DEV Community"}
  ```
  ````
  The video block holds one canonical watch URL that the editor writes itself. The card block holds one line of `JSON.stringify` output with exactly these keys (a one-line JSON value starts with `{`, so it can never close the fence).
- Elsewhere the fences are harmless: excerpts strip fenced code in the app (`src/core/utils/markdown-preview.utils.ts:32`), the gateway (`scripts/seo/content.mjs:7`) and the backend's plain text used for excerpts, search and AI (backend `services/post_content_helpers.go:15,44`), so JSON never shows up in cards, search or suggestion payloads. Agents reading Markdown through the Writer MCP see ordinary fences.
- **Old content:** a YouTube URL already written as a link stays a link (no auto-conversion). Other fences are unchanged. A pre-existing fence tagged `youtube` or `link-card` (an import can keep `language-*` fences, E3-BE-01 D5; MCP and raw `PUT` can write anything) is re-validated like any other and renders as an embed only if valid; otherwise the writing surface shows the explanation shell (the code stays reachable through the toggle) and the reading surface shows nothing, as in Rendering below.

### Validation (shared, re-run at every render)
- `src/core/utils/embed-blocks.mjs` (new; shared by the app and the gateway, like `public-post-code.mjs`, imported at `scripts/seo/urls.mjs:2-7`):
  - `parseYouTubeUrl(text)`: one trimmed line; `URL` parse; `http:`/`https:`; no user name or password; port empty; host exactly one of `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `youtube-nocookie.com`, `www.youtube-nocookie.com`; id from `/watch?v=`, `/embed/{id}`, `/shorts/{id}`, `/live/{id}` or `youtu.be/{id}`, matching `^[A-Za-z0-9_-]{11}$`; optional start from `t`/`start` as seconds or `1h2m3s`, kept only when 0 < s <= 86,400. Returns `{ id, start? }` or `null`. Playlists and every other parameter are dropped.
  - `youTubeWatchUrl({id, start})` (what the editor stores) and `youTubeEmbedSrc({id, start})` -> `https://www.youtube-nocookie.com/embed/{id}` (+ `?start=N`), always the privacy-enhanced domain.
  - `parseLinkCard(text)`: `JSON.parse` of the trimmed block, must be an object; `url` must pass `validateHttpUrl` (http/https, no user info, default port, <= 2048); `title` <= 200, `description` <= 300, `site_name` <= 100 runes after removing control characters and collapsing whitespace (empty -> absent; `site_name` falls back to the URL host); `image_url` kept only when `https:` (the gateway CSP allows `img-src https:` only, `scripts/seo/server.mjs:144`, and an `http:` image would be mixed content), no user info, <= 2048. Anything else -> `null`.
  - `serializeLinkCard(preview)` -> the one-line JSON with fixed key order.

### Rendering in the editor and the reader
- One composed `renderPreview` for Crepe's CodeMirror feature: the Mermaid config owns that single slot (`mermaid.ts:426-447`, merged once at `src/components/editor/CrepeEditor.tsx:407-458`). `createCodePreviewRenderer({ mermaid, embeds })` calls the Mermaid renderer for `mermaid`, the embed renderer for `youtube` / `link-card`, and returns `null` for anything else (no preview, plain code).
- **DOM only.** Crepe accepts a string preview and would insert it as HTML (`PreviewValue = null | string | HTMLElement`, `mermaid.ts:54`). Embed renderers always return an `HTMLElement` built with `document.createElement`, attributes set with `setAttribute` from validated values, text with `textContent`; never a string, never `innerHTML`. A test feeds markup-laden titles and asserts no element is created from them.
- Invalid block: in the writing surface a preview shell "This video link isn't a YouTube address." / "This link card can't be shown." (text only); in the reading surface the renderer returns an empty `div` with `hidden` so readers see nothing broken and never the raw JSON.
- **YouTube player** (only path that creates an iframe, only from `parseYouTubeUrl`):
  - `src` = `youTubeEmbedSrc(...)`; `title` = "YouTube video" (+ " starting at m:ss" when `start`); `loading="lazy"`; `referrerpolicy="strict-origin-when-cross-origin"` (YouTube's player refuses to play without a Referer naming the embedding site; this sends only the origin, never the post path); `sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"` (the player needs scripts and its own origin's storage; the frame is cross-origin so `allow-same-origin` gives it nothing of ours; no `allow-top-navigation`, `allow-forms`, `allow-modals`, `allow-downloads`); `allow="encrypted-media; picture-in-picture; fullscreen"` (no autoplay, camera, microphone, geolocation, clipboard or motion sensors); `allowfullscreen`; `width="560" height="315"` with CSS `width: 100%; height: auto; aspect-ratio: 16 / 9; border: 0`.
  - Below it a text link "Watch on YouTube" to the watch URL (`target="_blank"`, `rel="noopener noreferrer"`), so the video stays reachable if the frame is blocked.
- **Link card:** an `a` (`href` = validated `url`, `target="_blank"`, `rel="noopener noreferrer"`, the same rel ordinary body links get in the gateway, `scripts/seo/content.mjs:76-82`) containing an optional `img` and three text lines (title, description, site). Image: validated https `image_url`, `referrerpolicy="no-referrer"`, `loading="lazy"`, `decoding="async"`, `width="1200" height="630"` with CSS `max-width: 100%; max-height: 200px; aspect-ratio: 1.91 / 1; object-fit: cover`, `alt="Preview image from {site}"`; an `error` listener removes the image (the card stays). No title -> the host is the title line.
- **Reading surface controls:** `src/components/editor/crepe-theme.css` hides the whole `.tools` row of a code block that contains `.horizon-embed` when read-only (beside the Mermaid rules, `:645-672`), so readers never toggle to code or copy JSON. In the writing surface the toggle stays.
- The preview label and toggle are one setting for every language (`mermaid.ts:441-444`). They become neutral: label "Preview", toggle "Show code" / "Show preview" (Mermaid's "Show diagram" changes to "Show preview"; Open Question).

### Inserting (writing surface only)
- A slash-menu item "Embed a link" in the `advanced` group (as Mermaid's, `mermaid.ts:445-453`); `BlockEdit` exists only on the writing surface (`src/components/editor/crepe.features.ts:48-53,75`). Its `onRun(ctx)` asks the host page to open `EmbedLinkDialog` and receives an `insert` callback bound to that editor (`CrepeEditor` gets an optional `onRequestEmbed` prop threaded through `EditorWorkspace`, `src/features/editor/components/EditorWorkspace.tsx:34-56,90`, from `BlogEditorPage`).
- Dialog (Chakra `Modal` as `src/features/profile/components/EditProfileModal.tsx`): "Link" field -> "Preview". Client check with `validateHttpUrl` first.
  - YouTube address -> no request; shows "YouTube video {id}" (+ start) and "Insert video" (inserts a `youtube` block with `youTubeWatchUrl`).
  - Other address -> `POST /link-previews` with an `AbortController` (aborted on close or a new preview); 200 -> the card rendered by the same DOM builder inside the dialog, "Insert card" (inserts `serializeLinkCard(data)` built from the **response's** final `url`) or "Insert as plain link"; 422 -> "No preview is available for this link." + "Insert as plain link"; 400 -> the server's reason under the field; 429 -> "Try again in {n} seconds." (`ApiError.retryAfterMs`); 401 -> session flow; 403 -> "You can't add previews on this account."; status 0 -> "Couldn't reach the server." + Try again.
  - "Insert as plain link" inserts a paragraph with a link mark (text = the address).
- Pasting a URL keeps today's behaviour (a plain link); no automatic fetch.

### Gateway (server-rendered HTML)
- The gateway does not allow iframes today: its CSP is `default-src 'self'` with no `frame-src` (`scripts/seo/server.mjs:141-145`), and its Markdown renderer escapes fenced code (`scripts/seo/content.mjs:91-96`). Decision: **server-rendered HTML never contains an iframe or a third-party image.** `renderMarkdown` renders a valid `youtube` block as `<p><a href="{watch url}" rel="noopener noreferrer">Watch the video on YouTube</a></p>` and a valid `link-card` block as `<p><a href="{url}" rel="noopener noreferrer">{title or host}</a>{ - description}</p>`, all through `escapeHtml`; invalid blocks keep today's escaped `<pre><code>`.
- The browser app needs the player, so the CSP gains exactly `frame-src https://www.youtube-nocookie.com` (nothing else changes; `img-src https:` already covers card images).

## Constraints
- No backend change; **no new dependency** (Crepe's CodeMirror preview, BlockEdit menu and code-block node already exist; if implementation shows Crepe cannot do this without a new package, stop and raise it as an Open Question instead of adding one).
- Release: B3-FE-4 reaches production only after B3-BE-4 (E3-BE-06). Without it the dialog's previews answer 404 and the dialog offers "Insert as plain link"; YouTube embeds work regardless. The CSP change ships with this bundle.
- Design system: Chakra `Modal` (as existing modals), `Field`, `Input`, `Button`, `FeedbackSurface`, `LoadingIndicator`; embed DOM styled in `crepe-theme.css` with existing tokens/CSS variables (`--crepe-*`). Dawn: none inside the article; `Reveal` for the dialog result under `useMotionPolicy`. Ledger rows for new files; `yarn coverage:design-system` clean.
- Interface copy in English. Never run Prettier over `scripts/seo`.

## Non-Goals
- Other providers (Vimeo, X, CodePen), oEmbed, generic iframes, auto-embedding pasted links, proxying or storing preview images, a click-to-load facade for the player, previews for readers, editing card text in a form.

## States
| State | Behaviour |
|---|---|
| Valid `youtube` block | Sandboxed nocookie player + "Watch on YouTube" |
| Valid `link-card` block | Card; image only when https; image error -> card without image |
| Invalid block, writing | Text-only preview shell explaining why |
| Invalid block, reading | Nothing visible |
| Dialog idle / invalid link | Field error, no request |
| Dialog loading | "Preview" busy; Cancel aborts |
| 200 / 422 / 400 / 429 / 401 / 403 / status 0 | As in Decisions |
| Gateway HTML | Links only, escaped |

## Proposed Copy
- Slash menu: "Embed a link".
- Dialog: title "Embed a link"; field "Link", hint "A YouTube video becomes a player. Other links become a preview card."; buttons "Preview", "Insert video", "Insert card", "Insert as plain link", "Cancel", "Try again".
- YouTube confirmation: "YouTube video {id}" / "YouTube video {id}, starting at {m:ss}"; note "Plays from youtube-nocookie.com."
- Errors: "Enter a full address starting with https://." / "No preview is available for this link." / "Try again in {n} seconds." / "You can't add previews on this account." / "Couldn't reach the server."
- Invalid block shells (writing surface): "This video link isn't a YouTube address." / "This link card can't be shown."
- Player: iframe title "YouTube video" / "YouTube video starting at {m:ss}"; link "Watch on YouTube".
- Card image alt: "Preview image from {site}".
- Gateway: "Watch the video on YouTube".
- Code-block preview controls: label "Preview"; toggle "Show code" / "Show preview".

## Accessibility and Responsive
- The iframe has a title; the watch link follows it; focus can enter and leave the player with Tab.
- The card is one link whose name is title + description + site + image alt; it keeps a visible focus ring and a 44 px minimum height.
- The dialog traps focus, returns it to the editor on close, and announces results in a mounted polite region.
- 320 px: the player is full width at 16:9; the card stacks the image above the text; long titles wrap.
- A human checks by eye: a post with a video, a card with image, a card without image and an invalid block, in the editor (writing and preview) and the reader, at 320, 768, 1440 px, light and dark, reduced motion; the network panel shows the player loading only from `www.youtube-nocookie.com` and only when scrolled near, the card image request without a Referer; the browser console shows no CSP violation.

## Acceptance Criteria
- [ ] AC1 — `parseYouTubeUrl`, `youTubeEmbedSrc`, `parseLinkCard`, `serializeLinkCard` behave as specified, including hostile inputs (look-alike hosts, user info, ports, `javascript:`, extra lines, bad ids, non-objects, `http:` images, markup in text).
- [ ] AC2 — Only a valid `youtube` block produces an iframe, always on `www.youtube-nocookie.com`, with the exact sandbox, allow, referrerpolicy, loading and title.
- [ ] AC3 — Cards: escaped text, validated link, https image with `referrerpolicy="no-referrer"`, lazy, constrained size and alt; image error removes the image; renderers never return strings or use `innerHTML`.
- [ ] AC4 — Invalid blocks: explanation while writing, nothing visible while reading; readers never see the code toggle or Copy on embeds; Mermaid keeps working.
- [ ] AC5 — Dialog: YouTube without a request; previews with abort; 200/422/400/429/401/403/status 0 handled; inserts the right block or a plain link.
- [ ] AC6 — Gateway: links only for valid blocks, escaped; escaped code for invalid ones; CSP adds only `frame-src https://www.youtube-nocookie.com`.
- [ ] AC7 — States, keyboard, names, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC8 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

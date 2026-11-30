# Plan: E3-FE-03 — AI tag and description suggestions on the publish page

Spec: `.omc/specs/deep-interview-e3-fe-03-ai-suggestions.md`. Bundle B3-FE-2 `publish-page` (wave 1), after E3-FE-02 in the same bundle. Contract: E3-BE-03 API Contract. Line numbers are on `epic-horizon-e3` @ `06e9109`; E3-FE-02 lands first on `PublishBlogPage.tsx`.

## Requirements Summary
- Suggestions API client with a 25 s deadline and abort.
- Pure logic: error mapping, tag filtering and grouping, Markdown escaping, description insertion point.
- `useSuggestions` hook: request lifecycle, 503 latch, 429 wait, accept/undo with one save at a time and rollback.
- `AiSuggestionsPanel` under the publish panel, hidden for published posts.

## Acceptance Criteria
1. AC1 — Opt-in, note, hidden for published.
2. AC2 — Request and rendering of results.
3. AC3 — Error states.
4. AC4 — Accept/undo, save, rollback, escaping, insertion point.
5. AC5 — Publish, Schedule, Back to editor carry changes.
6. AC6 — Accessibility and widths (owner by eye).
7. AC7 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. API and pure logic (AC2-AC4). `src/features/editor/suggestions/suggestions.types.ts` (new): `ApiSuggestions { tags: { name: string; existing: boolean }[]; description: string | null }`. `suggestions.api.ts` (new): `requestSuggestions(postId, { signal })` -> `apiService.post('/posts/${postId}/suggestions', undefined, { signal, timeoutMs: 25_000 })`, validating the shape (non-array `tags`, non-string names or a non-string/non-null description -> treated as 502). `suggestions.logic.ts` (new, pure): `groupSuggestedTags(tags, currentTags)` (lower-case, drop empty, drop > 32 characters, drop names already on the post, de-duplicate, keep order; returns `{ existing, fresh }`); `inertDescription(text)` (removes `` \ ` * _ [ ] < > | ~ # ``, strips a leading `-`/`+`/`>`/`1.`/`1)` marker, collapses whitespace and newlines, caps at 160 characters at a word boundary; no backslash escaping, because excerpts keep backslashes, backend `services/post_content_helpers.go:37-66`, gateway `scripts/seo/content.mjs:14`); `insertDescription(markdown, description)` -> `{ next, previous }` using `extractArticleCoverImage` (`src/features/blog/articleCoverImage.logic.ts:145-180`) to place it after a lifted cover and its caption, else at the top, separated by a blank line; `suggestionsErrorState(error)` mapping 403/404/422/429/502/503/0 to `{ kind; message; retryAt? }`. Tests `suggestions.logic.test.ts`: `groups existing and new tags in model order`, `drops tags over 32 characters, empty names and tags already on the post`, `lower-cases names`, `removes link, image, emphasis, heading, list, table and html syntax`, `collapses newlines in the description`, `leaves no backslash in the excerpt of the inserted paragraph` (through `generateMarkdownExcerpt`, `src/core/utils/blog-mapping.utils.ts:46-51`, and the gateway's `buildExcerpt`), `inserts after a lifted cover and its caption`, `inserts at the top when the body does not open with an image`, `keeps the reader's lifted cover unchanged after insertion` (round-trip through `extractArticleCoverImage`), `maps 503 to unavailable and 502 to retry`, `uses Retry-After for 429`; `suggestions.api.test.ts`: `posts with a 25 s deadline and the signal`, `treats a malformed body as a failed suggestion`.
- [ ] 2. Hook (AC1, AC3-AC5). `src/features/editor/suggestions/useSuggestions.ts` (new): input `{ post: PublicPostRecord; onSaved(post) }`; `ask()` (aborts a previous request; nothing on mount), `addTag(name)`, `undoTag(name)`, `addDescription()`, `undoDescription()`; each accept builds the next `{ title, content_markdown, content_json, tag_names }`, calls `getEditorPostService().saveDraft(String(post.id), next)` (`src/features/editor/editor-post.service.ts:31-40`; it returns a `BlogPost`, `:12-15`), then `loadEditablePost(id, userId)` (`:27-29`) and hands the reloaded `PublicPostRecord` to `onSaved`; one at a time; rolls back on save failure; on reload failure keeps a local merge (markdown + tag names) and sets the "Reload the page" notice; `unavailable` latches on 503 for the page visit; `retryAt` from 429. Tests `useSuggestions.test.tsx` (jsdom, api and editor service mocked, fake timers): `sends nothing until ask is called`, `aborts the previous request when asked again`, `aborts on unmount`, `latches unavailable on 503`, `waits Retry-After before allowing another ask`, `adds a tag with one save and one reload and updates the post`, `keeps a local merge and the notice when the reload fails`, `rolls back a tag when the save fails`, `adds and undoes the description with the exact previous markdown`, `ignores a second accept while one save is pending`.
- [ ] 3. Panel and page wiring (AC1, AC2, AC5, AC6). (`onSaved` receives a `PublicPostRecord` from the reload, so `setBlog` type-checks.) `src/features/editor/suggestions/components/AiSuggestionsPanel.tsx` (new): `Surface` with heading, note (`aria-describedby` on the button), button, results with two labelled `ul`s of `Chip` + Add/Added/Undo buttons, text "New" marker, description text + Add/Undo, mounted polite status region, `Reveal`/`Stagger`/`StateHandoff` under `useMotionPolicy`. `src/features/editor/pages/PublishBlogPage.tsx:229-275`: wrap `PublishPanel` and `{blog.status !== 'published' ? <AiSuggestionsPanel post={blog} onSaved={setBlog} /> : null}` in a `Stack`; Publish (`:173-181`) and Back to editor (`:214-217`) already read `blog`, which now holds the saved values. Tests `AiSuggestionsPanel.test.tsx` (static markup): `shows the data note before any request`, `renders existing and new tags in separate labelled lists with a New marker`, `renders the description as text, not markdown`, `renders the unavailable line after 503`, `renders Try again after 502`, `mounts the status region empty`; `PublishBlogPage.suggestions.test.tsx` (new, jsdom, services mocked): `does not render suggestions for a published post`, `publishes with an added tag`, `schedules after an added description without a second save`, `passes the saved post to Back to editor`.
- [ ] 4. Ledger and docs (AC7). Rows for `AiSuggestionsPanel.tsx` (editor-publishing-pattern), owner `E3-FE-03`; updated row for `PublishBlogPage.tsx`; regenerate `design-system/coverage-report.md`; `design-system/pages/editor.md` (publish page: suggestions section, opt-in rule, data note); `docs/agent-guides/domain.md` (suggestions are opt-in, accepted items save the draft immediately, description is inserted syntax-free after the lifted cover).

## Files Touched
src/features/editor/suggestions/suggestions.types.ts (new); src/features/editor/suggestions/suggestions.api.ts (new); src/features/editor/suggestions/suggestions.api.test.ts (new); src/features/editor/suggestions/suggestions.logic.ts (new); src/features/editor/suggestions/suggestions.logic.test.ts (new); src/features/editor/suggestions/useSuggestions.ts (new); src/features/editor/suggestions/useSuggestions.test.tsx (new); src/features/editor/suggestions/components/AiSuggestionsPanel.tsx (new); src/features/editor/suggestions/components/AiSuggestionsPanel.test.tsx (new); src/features/editor/pages/PublishBlogPage.tsx; src/features/editor/pages/PublishBlogPage.suggestions.test.tsx (new); design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/editor.md; docs/agent-guides/domain.md

## Patterns to Follow
- Abortable requests and 429 wait: `src/features/search/useSiteSearch.ts`, `src/features/search/search.logic.ts:26-33`, `src/core/services/api.service.ts:11-27,118-143`.
- Saving a draft: `src/features/editor/editor-post.service.ts:31-40`; publish payload `src/features/editor/pages/PublishBlogPage.tsx:173-181`.
- Cover lifting rule the insertion must respect: `src/features/blog/articleCoverImage.logic.ts:139-180`.
- Status outside `Field`'s error channel: `PublishBlogPage.tsx:263-274`.

## Risks
- **Draft leaves the system on click:** title, tags and up to 4,000 characters go to OpenRouter (E3-BE-03 D3-D4). Mitigation: opt-in only, the note names what is sent, no automatic call. The backend reads the saved post; the publish page always shows the saved post, so what the author sees is what is sent.
- **Accept unpublishes a live post:** `updateDraft` sends `status: 'draft'` (`src/core/services/blog.service.ts:490-496`); the panel is not rendered for published posts, asserted by a test.
- **Local draft backup:** the editor's recovery notice compares a browser backup with the server copy (`src/features/editor/hooks/useDraftRecovery.ts`); after an accepted description the server copy is newer, so an older backup should not be offered. The owner checks it once by eye (Verification); a fix, if needed, belongs to the draft-recovery logic, not here.
- **Stale `content_json`:** sent unchanged with a changed Markdown; Markdown is canonical (`docs/agent-guides/domain.md:18-20`) and the reader renders Markdown only.
- **Older backend 404:** would be read as a missing post and navigate away; release order (B3-BE-2 first) prevents it.
- **HTTP-date `Retry-After`:** `ApiError.retryAfterMs` only parses a delay in seconds; an HTTP-date value is ignored and the wait falls back to the default (20 s for suggestions). The backend sends seconds today. Not handled (review M10).
- **Late draft PUT after a key change:** a save already sent when the viewer or post changes still reaches the backend for the post it was built for; only its answer is dropped (review M5).
- **Tag Undo and "Suggest again":** a new answer starts a new set, so an earlier tag's Undo goes away; the tag stays on the post and is removed in the editor. By design (review M8).
- **429 wait and switching posts:** switching to another post and back resets the wait timers; the backend limiter still answers (review M9).
- **Profile refresh during an accept:** a profile or list refresh while an accept is saving can reload stale post data into the shared cache. Pre-existing (review M12).
- **Tag length mismatch:** the backend may suggest names of 33-50 characters that the editor's tag field refuses (`src/features/editor/components/EditorTagField.tsx:23-24`); they are not offered (Open Question).
- Shared files with other E3 FE tickets and merge order (B3-FE-1, then B3-FE-2, then B3-FE-3, then B3-FE-4):
  - `PublishBlogPage.tsx` — E3-FE-02 (same bundle, before this ticket), E3-FE-05 (B3-FE-3 replaces the post-publish `navigate`). B3-FE-2 merges before B3-FE-3.
  - `design-system/pages/editor.md`, ledger, coverage report, `domain.md` — every bundle.
- Shared with E2 FE work: none of these source files is in an E2 plan; rebase on `epic-horizon-e2` after the E2 FE bundles merge.

## Verification
`yarn test src/features/editor src/features/blog/articleCoverImage.test.ts` ; `yarn test scripts/seo` (bundle gate; no gateway change in this ticket) ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E3-BE-03: flag off (one click, unavailable line); flag on: ask (network panel: exactly one request, none on load), see existing and new tags apart, add two tags and the description (preview updates; one PUT each), undo one, publish (tags and first paragraph on the post; the reading page still opens with the same cover); a second draft: add a description, Schedule (kept); ask six times quickly (wait shown); stop the AI provider (502, Try again); open the editor after accepting and check the recovery notice does not offer an older copy; 320/768/1440 px, light and dark, reduced motion, VoiceOver.

## ADR
- Decision: an opt-in panel on the publish page whose accepted items are saved to the draft one by one; the description becomes a syntax-free first paragraph placed after the lifted cover.
- Drivers: drafts are private and sent only on click; no description column; Schedule sends only a timestamp.
- Alternatives: applying accepted items only on Publish (lost on Schedule and on Back to editor); an automatic call on page load (sends the draft without consent, spends the AI budget); editing suggestions inline (more UI than the value).
- Why chosen: every exit from the page sees the same saved state; the author decides each change.
- Consequences: each accept is one PUT; the description lives in the body until a description field exists.
- Follow-ups: a stored description / meta description at the next schema gate (E3-BE-03 OQ1); reconcile tag length limits.

## Open Questions
- Where the accepted description lives: inserted as the first paragraph (after a lifted cover). Recommendation: yes for E3 (E3-BE-03 OQ1).
- Accepted suggestions save the draft immediately instead of waiting for Publish. Recommendation: yes; Schedule and Back to editor would otherwise lose them.
- Suggested tag names longer than the editor's 32-character limit are not offered. Recommendation: hide them until the 32 vs 50 limit is reconciled in the backend.
- Name the provider ("OpenRouter") in the data note. Recommendation: yes; it is the only destination (E3-BE-03 Constraints).


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator under the owner's standing instruction to take the recommended option on every open question; these override anything above that conflicts.
- Schema S3 exactly as recorded in IMPLEMENTATION_PLAN.md section 6 (migration 000028, owned by B3-BE-2); no other schema change in E3.
- Every open question in this plan takes the recommendation written in it.
- E3 code starts only after the E2 bundles have merged into epic-horizon-e2; each E3 bundle branch is cut from the then-current epic-horizon-e3 after merging epic-horizon-e2 into it, so migrations stay in order (000025-000027 before 000028).
- Anything that can only be confirmed on production (the public MCP address, the Codex snippet, YouTube player behaviour) is listed for the owner and never guessed into code; the MCP address comes from existing configuration.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

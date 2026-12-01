# Spec: E3-FE-03 — AI tag and description suggestions on the publish page

## Metadata
- Epic / Bundle: E3 / B3-FE-2 `publish-page` (wave 1, after E3-FE-02 in the same bundle)
- Type: brownfield
- Base: `epic-horizon-e3` @ `06e9109` (E0 + E1 code, E2 plans; E2 FE code is built in parallel)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E3-BE-03 (`POST /posts/{id}/suggestions`, no body, owner only -> 200 `{data: {tags: [{name, existing}], description: string | null}}` with 0-5 tags, existing first, tags already on the post dropped; 400; 401; 403; 404 `Post not found`; 422 `Add a title or some content first`; 429 with `Retry-After` (per user burst 5, 1 token / 20 s); 502 `Could not get suggestions, please try again`; 503 `AI suggestions are not available`. The input is the **saved** post: title, current tag names, up to 4,000 characters of plain text, plus up to 100 public tag names; nothing is stored; there is no description column, E3-BE-03 OQ1 recommends "insert as first paragraph")

## Goal
On the publish page the author can ask, only by clicking, for 3-5 tags and a one-sentence description. Before clicking they are told exactly what is sent to an AI service. Each suggestion is added one at a time by the author; tags that already exist on Horizon are shown apart from new ones; the description can be added as the post's first paragraph. Nothing changes without a click.

## Decisions
- **Placement:** an `AiSuggestionsPanel` section in the left column under `PublishPanel` (`src/features/editor/pages/PublishBlogPage.tsx:229-275`; the grid cell becomes a `Stack` of the panel and this section). Shown only while the post is not published (`blog.status !== 'published'`): accepting saves the draft with `updateDraft`, which sends `status: 'draft'` (`src/core/services/blog.service.ts:490-496`) and would unpublish a live post.
- **Opt-in:** a button "Suggest tags and a description". No request on page load, focus, typing or publish. The data note is visible next to the button before any click (Copy).
- **Request:** `POST /posts/{id}/suggestions` with `timeoutMs: 25_000` (the backend allows its AI call up to 20 s, E3-BE-03 D5; the default 10 s deadline, `src/core/services/request-deadline.ts:20`, would cut it) and an `AbortController` aborted on unmount or on a new request. The saved post is what is sent; the page already shows the saved post (`PublishBlogPage.tsx:90-96`).
- **503:** the panel collapses to one line "AI suggestions aren't available right now." and the button is gone for this page visit (no retry; it is configuration, not a transient error). **502:** message with a "Try again" button. **422:** "Add a title or some content first." **429:** "Try again in {n} seconds." and the button disabled until then (`ApiError.retryAfterMs`, `src/core/services/api.service.ts:11-27`; default wait as `src/features/search/search.logic.ts:30-33`). **404:** the page's load-failure path. **401:** session flow. **403:** "You can't ask for suggestions on this post." **Status 0 / offline:** "Couldn't reach the server. Try again." with Try again.
- **Tags shown distinctly:** two labelled lists, "Tags already on Horizon" (`existing: true`) and "New tags" (`existing: false`), each item with a visible text "New" marker in the second list (not colour alone). Names are lower-cased like the editor's tag field (`src/features/editor/components/EditorTagField.tsx:33`). Suggestions longer than the editor's 32-character limit (`EditorTagField.tsx:23-24`) are not offered (the backend allows 50, E3-BE-03 D8; see Open Questions). Each item has "Add" (`aria-label="Add tag {name}"`); once added it shows "Added" and "Undo".
- **Description:** shown as plain text with "Add as first paragraph". Model output is made inert before insertion by **removing** the characters that carry Markdown or HTML syntax (`` \ ` * _ [ ] < > | ~ # ``), stripping a leading list or quote marker (`-`, `+`, `>`, `1.`, `1)`), collapsing whitespace and capping at 160 characters, so it cannot become a link, image, emphasis, heading, list, table or HTML. Backslash escaping was rejected: the excerpt builders do not remove backslashes (backend `services/post_content_helpers.go:37-66`; the gateway turns them into spaces, `scripts/seo/content.mjs:14`), so `guessing\.` would reach cards, RSS and `og:description`. A bare URL in the sentence stays text and may be auto-linked by GFM, which the author sees before adding it. Insertion point: after the lifted cover image and its caption when the body opens with one (reuse `extractArticleCoverImage`, `src/features/blog/articleCoverImage.logic.ts:145-180`, so the reader still lifts the same cover and does not mistake the description for a caption), otherwise at the top. "Undo" restores the exact previous Markdown.
- **Accept = save at once:** each Add/Undo calls `getEditorPostService().saveDraft(postId, { title, content_markdown, content_json, tag_names })` (`src/features/editor/editor-post.service.ts:31-40`), then reloads the post with `loadEditablePost` (`:27-29`) and replaces `blog` with it (`saveDraft` returns a `BlogPost`, `:12-15`, not the `PublicPostRecord` the page holds, and a new tag has no id until the server creates it). If the reload fails after a successful save, the page keeps a local merge of `content_markdown` and the tag names and says "Saved. Reload the page to see the latest version." So Publish (which sends the same fields, `PublishBlogPage.tsx:173-181`), Schedule (which sends only the time, `:183`) and "Back to editor" (which hands `blog` through router state, `:214-217`, read at `src/features/editor/hooks/useBlogPost.ts:59`) all see the accepted state. One save at a time; on failure the change is rolled back and the error shown. `content_json` is sent unchanged (legacy, Markdown is canonical, `docs/agent-guides/domain.md:18-20`).
- **Preview:** the landing preview recomputes from `blog` (`PublishBlogPage.tsx:147`), so added tags and a description that becomes the excerpt show at once.
- No tag is created by the suggestion call; a new tag is created by the normal save, as when the author types it in the editor.

## Constraints
- No backend change; no new dependency.
- Release: B3-FE-2 reaches production only after B3-BE-2 with `POST_SUGGEST_ENABLED` configured. With the flag off the endpoint answers 503 and the panel says the feature is unavailable after the first click. Against an older backend the route answers 404, which the page would treat as a missing post: the release order prevents it (Risks).
- Design system: `Surface`, `Heading`, `Text`, `Button`, `Chip`, `StatusBadge`-style text marker, `FeedbackSurface`, `LoadingIndicator`, `RetryAction`; Dawn: `Reveal` for results, `Stagger` for the tag lists, `StateHandoff` Add -> Added, all under `useMotionPolicy`. Ledger rows for new files; `yarn coverage:design-system` clean.
- Interface copy in English.

## Non-Goals
- Automatic suggestions, suggestions in the editor, a stored description or SEO meta description (next schema gate), topic suggestions, editing a suggestion before adding it (the author edits in the editor afterwards).

## States
| State | Behaviour |
|---|---|
| Published post | Panel not rendered |
| Idle | Note + button |
| Loading | Button busy "Asking for suggestions"; polite status |
| Results | Two tag lists (each may be empty) and the description, or "No suggestions this time." when all are empty |
| Saving an accept | That item's button busy; others disabled |
| Accept failed | Rolled back; "Couldn't save that change. Try again." |
| 422 / 429 / 502 / 503 / 403 / status 0 | As in Decisions |
| Abort (unmount / new request) | No message; the newer request wins |

## Proposed Copy
- Section heading "Suggestions"; lead "Get tag and description ideas for this draft."
- Data note: "Uses an AI service. When you click, this draft's title, its tags and up to 4,000 characters of its text are sent to OpenRouter to generate suggestions. Nothing changes until you add one."
- Button "Suggest tags and a description"; busy "Asking for suggestions"; again "Suggest again".
- Lists: "Tags already on Horizon", "New tags"; marker "New"; buttons "Add", "Added", "Undo".
- Description: label "Suggested description"; button "Add as first paragraph"; added state "Added as the first paragraph" + "Undo".
- Empty: "No suggestions this time."
- Errors: "AI suggestions aren't available right now." / "Couldn't get suggestions." + "Try again" / "Add a title or some content first." / "Try again in {n} seconds." / "You can't ask for suggestions on this post." / "Couldn't reach the server. Try again." / "Couldn't save that change. Try again."
- Status announcements: "Suggestions ready." / "Added tag {name}." / "Added the description."

## Accessibility and Responsive
- The note is plain text adjacent to the button and referenced by `aria-describedby`.
- Results are announced once through a mounted polite region; focus moves to the "Suggestions ready" heading after loading.
- Each list is a `ul` with a heading; every control has a name containing the tag; the "New" marker is text.
- At 320 px tags wrap; buttons keep 44 px.
- A human checks by eye: 320, 768, 1440 px; light and dark; reduced motion; VoiceOver hears the note before the button and one announcement per result and accept.

## Acceptance Criteria
- [ ] AC1 — No request until the button is clicked; the data note is visible beforehand; not rendered for a published post.
- [ ] AC2 — Request with a 25 s deadline and abort; 200 renders existing and new tags in separate labelled lists with a text marker, drops names over 32 characters, shows the description as text.
- [ ] AC3 — 503 hides the feature; 502 and status 0 offer Try again; 422, 429 (wait), 403, 404, 401 as specified.
- [ ] AC4 — Add/Undo for a tag and for the description save the draft once each, reload the post, roll back on failure, and update the preview; the description is stripped of Markdown/HTML syntax characters (its excerpt equals the cleaned sentence, no backslashes) and inserted after a lifted cover and caption or at the top.
- [ ] AC5 — Publish, Schedule and Back to editor carry accepted changes.
- [ ] AC6 — States, keyboard, names, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

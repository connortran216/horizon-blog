# Spec: E3-FE-05 — Author removes comments on their own post; after-publish screen

## Metadata
- Epic / Bundle: E3 / B3-FE-3 `author-pages` (wave 1, after E3-FE-04 in the same bundle)
- Type: brownfield
- Base: `epic-horizon-e3` @ `06e9109` (E0 + E1 code, E2 plans; E2 FE code is built in parallel)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E3-BE-05 (no API change: `DELETE /posts/{id}/comments/{comment_id}` -> 200 `{data: {id, is_removed: true, retain_tombstone}}`; 400; 401; 403 `You are not allowed to perform this comment action`; 404 `Comment discussion not found`; 409 `This comment has been removed`; 429. `GET /posts/{id}/comments` gives the owner `can_remove: true` on every visible comment and `discussion.can_manage_comments: true`; removed comments carry `content: null`, `author: null`, `is_removed: true` for everyone; a removed comment stays as a tombstone only while it has visible replies and is then still counted, backend `repositories/gorm_comment_store.go:166-178,238`)

## Goal
The author of a post can remove any reader's comment on it from the post page, after a confirmation that says what removing someone else's comment does, and the comment then shows the existing removed state. Right after publishing, the author lands on a small "Your blog is live" screen with the link, share options, a preview of the shared card and the next things to do.

## Decisions
### Comment removal
- **The control already exists.** `CommentActions` shows "Remove" whenever `comment.canRemove` (`src/features/comments/components/CommentActions.tsx:65-69`), and the backend already sets `can_remove` for the post owner (backend `services/comment_service.go:460-474`). This ticket adds what is missing for an author acting on **someone else's** comment: distinct confirmation copy, precise error handling, a correct count, an owner hint and tests that lock the behaviour.
- **Who is moderating:** `comment.canRemove && !comment.canEdit`. The backend sets `can_edit` only for the comment's own author (`!removed && isAuthor`, backend `services/comment_service.go:473`), and comments carry no author id (`src/features/comments/comments.types.ts:79-96`). A pure helper `removalKind(comment)` -> `'own' | 'moderation'`.
- **Confirmation:** the existing `AlertDialog` (`CommentActions.tsx:72-104`) keeps its structure; header, body and button text come from `removalCopy(kind, authorName)`. The own-comment copy stays as today.
- **Errors (remove only):** today any mutation failure shows "That comment could not be saved" (`src/features/comments/components/CommentSection.tsx:107-114`). `useBlogComments.removeComment` (`src/features/comments/useBlogComments.ts:225-278`) records `{ action: 'remove', status }` and the section shows: 409 -> the comment is marked removed locally (same reducer path as a success with `retainTombstone: true`) and "This comment had already been removed."; 404 -> "This comment is no longer here." and the first page reloads; 403 -> "You can't remove this comment."; 429 -> "Too many changes at once. Try again in {n} seconds." (`ApiError.retryAfterMs`); others -> "That comment couldn't be removed. Try again." The dialog stays open on failure as today (`CommentActions.tsx:43-50`).
- **Count fix:** `commentCount` is decremented only when `retainTombstone` is false (`useBlogComments.ts:268-270` decrements always; the backend keeps counting a tombstone).
- **Removed state:** unchanged rendering (`src/features/comments/components/CommentItem.tsx:89-90` and the design system's conversation rules); tests prove an author removal produces it.
- **Owner hint:** when `discussion.canManageComments`, one metadata line under the Discussion heading (`CommentSection.tsx:85-91`): "You can remove comments on your post."

### After-publish screen
- **Route:** `/blog-editor/published?id={id}`, lazy, `ProtectedRoute requiredPermission="content:manage:own"`; private in the gateway through the `/blog-editor/` prefix (`scripts/seo/urls.mjs:186-194`). The publish path navigates here instead of to the public post (`src/features/editor/pages/PublishBlogPage.tsx:173-181`); the schedule path is unchanged (`:183-191`).
- **Load:** the post through `getEditorPostService().loadEditablePost(id, user.id)` (`src/features/editor/editor-post.service.ts:27-29`). Not published -> `replace` to `/blog-editor/publish?id={id}`; load failure -> the same profile fallback the publish page uses (`PublishBlogPage.tsx:90-96`). A bad or missing `id` -> profile.
- **Content (kept simple):** h1 "Your blog is live"; the absolute public link (`window.location.origin + toPublicPostPath(id)`, `src/core/utils/public-post-code.mjs:35`) as text with `ShareAction` (copy and networks, `src/design-system/patterns/reader/ShareAction.tsx:41-50`); a "Preview when shared" card built from the same fields the gateway uses for `og:` tags: cover (`mapApiPostToSummary(...).featuredImage`, which follows the chosen cover after E3-FE-02), title, an excerpt of 180 characters, the site host; next actions: "View your blog" (primary), "See how it does" to `/analytics/blog/{id}` only with `analytics:read:own` (`src/Routes.tsx:124-131`), "Write another blog" (`/blog-editor`), "Back to your profile". The preview says it is approximate: each network draws its own card.
- **Motion:** one `Reveal` for the panel under `useMotionPolicy`; no confetti.

## Constraints
- No backend change; no new dependency.
- Release: comment changes need nothing new from the backend (the capability exists); E3-BE-05's lock-order fix should be deployed before or with B3-FE-3, which ships with E3-FE-04 after B3-BE-3. The after-publish screen needs no backend change.
- Design system: `Button` (danger tone), Chakra `AlertDialog` as today, `FeedbackSurface`, `Text`, `ContentContainer`, `Section`, `Heading`, `ActionLink`, `ShareAction`, `ResponsiveImage`, `Surface`, `PanelLoading`. Ledger rows for new files; `yarn coverage:design-system` clean.
- Interface copy in English.

## Non-Goals
- Bulk removal, a moderation queue, notifying the commenter (E3-BE-05 OQ2), restoring comments, banning readers; on the after-publish screen: scheduling, editing, analytics charts, real network card rendering.

## States
| State | Behaviour |
|---|---|
| Reader, not the author | No Remove on others' comments (API decides) |
| Author, own comment | Remove with the existing copy |
| Author, reader's comment | Remove with the moderation copy |
| Removing | Confirm button busy (existing) |
| 200 with tombstone | Comment shows the removed state; count unchanged |
| 200 without tombstone | Comment leaves the list; count -1 |
| 409 / 404 / 403 / 429 / other | As in Decisions; dialog stays open except 409 and 404 (closed after the list updates) |
| After publish, loading | `PanelLoading` |
| After publish, not published | Redirect to the publish page |
| After publish, load failure | Profile fallback |
| Clipboard refused | `ShareAction`'s own announced failure |

## Proposed Copy
- Moderation dialog: header "Remove this reader's comment?"; body "You're the author of this post, so you can remove comments on it. {Name}'s comment will be hidden for everyone, and replies stay in place. This can't be undone."; buttons "Cancel", "Remove comment"; busy "Removing the comment". When the author is unknown: "This comment will be hidden for everyone ...".
- Own-comment dialog: unchanged ("Remove this comment?" / "Its text will no longer be visible. Replies remain in context when needed.").
- Errors: "This comment had already been removed." / "This comment is no longer here." / "You can't remove this comment." / "Too many changes at once. Try again in {n} seconds." / "That comment couldn't be removed. Try again."
- Owner hint: "You can remove comments on your post."
- After publish: eyebrow "Published", h1 "Your blog is live", lead "Readers can find it now. Share the link, or keep writing."; label "Link to your blog"; share button label from `ShareAction` ("Share"); section "Preview when shared" with note "Networks draw their own cards; this is close to what they show."; actions "View your blog", "See how it does", "Write another blog", "Back to your profile".

## Accessibility and Responsive
- Remove buttons keep the comment author's name in their accessible name for moderation ("Remove {Name}'s comment"); the dialog focuses Cancel (least destructive, existing).
- Errors render in the section's existing feedback surface with a heading; a 404 reload announces "Comments updated." through a polite region.
- After-publish: h1 receives focus on arrival; the link wraps (`overflowWrap: anywhere`); actions stack under `sm`.
- A human checks by eye: post page as author at 320/768/1440 px with nested replies; light and dark; reduced motion; the after-publish screen at the same widths; keyboard through Share and the actions; VoiceOver hears the moderation dialog.

## Acceptance Criteria
- [ ] AC1 — Author sees Remove on readers' comments (from `can_remove`), the moderation copy for others' comments and the existing copy for their own.
- [ ] AC2 — Successful removal shows the existing removed state; count changes only without a tombstone.
- [ ] AC3 — 409, 404, 403, 429 and other failures handled as specified.
- [ ] AC4 — Owner hint under the Discussion heading only when `canManageComments`.
- [ ] AC5 — Publishing now lands on `/blog-editor/published?id=`; the screen shows the link, Share, the preview, and the actions (analytics only with permission); unpublished -> publish page; private in app and gateway.
- [ ] AC6 — States, keyboard, names, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

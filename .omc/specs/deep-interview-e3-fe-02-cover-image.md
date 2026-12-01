# Spec: E3-FE-02 — Choose a cover image on the publish page

## Metadata
- Epic / Bundle: E3 / B3-FE-2 `publish-page` (wave 1, with E3-FE-03; this ticket first)
- Type: brownfield
- Base: `epic-horizon-e3` @ `06e9109` (E0 + E1 code, E2 plans; E2 FE code is built in parallel)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E3-BE-02 (`PUT /posts/{id}/cover {"media_id": <id> | null}` -> 200 `{data: {post_id, cover_media_id, cover_image}}`, also when unchanged; 400 `media_id is required`; 401; 403; 404 `Post not found` / `Media not found` (media of another post answers the same); `PostData.cover_media_id` nullable; summaries return `cover_image: "media://{id}"` when chosen, else the first image as today)

## Goal
On the publish page the author sees the images of this post as thumbnails and picks one as the cover, or keeps "First image (default)". The landing-page preview on the same screen and every card afterwards show the chosen cover; the social image the gateway serves for the post follows it too.

## Decisions
- **Candidates:** the `media://{id}` tokens of the saved Markdown in order of first appearance (`parseMediaIdsFromMarkdown`, `src/features/media/media.tokens.ts:15`), de-duplicated, resolved through `resolveMediaSources` (`src/features/media/media.api.ts:233`) for thumbnails (smallest variant). External image URLs are not candidates (the backend accepts only this post's media, E3-BE-02 D5); a note says so when the post has external images. The current `cover_media_id`, if it is no longer in the Markdown (E3-BE-02 D9), is listed first with "No longer in the post".
- **Control:** a `Field` "Cover image" inside `PublishPanel`'s children, above the series field (`src/features/editor/pages/PublishBlogPage.tsx:245-275`): a radio group (design-system `Radio`) whose first option is "First image (default)" and then one option per candidate, each a thumbnail with a visible label "Image {n}" and the image's caption when the Markdown has one. Thumbnails use `ResponsiveImage` at a fixed 16:9 box. Hidden when there are no candidates and no current cover (the default is the only possibility); then a one-line hint replaces it.
- **Saving:** choosing an option sends `PUT /posts/{id}/cover` at once (it is its own idempotent resource, nothing to do with Publish or Schedule); the group is disabled while the request runs; success updates `blog.cover_media_id` from the response; failure restores the previous choice and shows the error under the field. No retry loop.
- **Preview and cards:** a shared helper `coverReferenceFor(record)` returns `media://{cover_media_id}` when set, else the first Markdown image. `mapApiPostToSummary` (`src/core/utils/blog-mapping.utils.ts:63-90`, `featuredImage` at `:83`) uses it, so every summary built from a full post record follows the cover: the publish preview (`PublishBlogPage.tsx:147`, `PublishBlogPreviewCard.tsx:40-47`), `BlogRepository.transformPostForDisplay` (`src/core/repositories/blog.repository.ts:254-257`), `BlogService.formatPostForDisplay` (`src/core/services/blog.service.ts:115-119`) and the search result mapping (`:155`). `enrichBlogPostDisplayFields` (`blog-mapping.utils.ts:125-137`) maps the local `BlogPost` type, which carries no cover id, and is left unchanged. Public summaries already carry `cover_image` (`blog-mapping.utils.ts:107`), so public cards change with no FE work.
- **Reading page unchanged:** the article page keeps lifting the first image out of the body as its cover (`src/features/blog/articleCoverImage.logic.ts:145-180`); the chosen cover is for cards, the publish preview and the social image. The stale comment that `/posts/:id` has no cover field (`src/features/blog/components/BlogReaderFrame.tsx:122-125`) is rewritten to say so. Open Question.
- **Social image:** the gateway's post image source (`scripts/seo/backend.mjs:927-965`) uses `media://{cover_media_id}` when the record has one, else the first Markdown image as today; `normalizePost` (`:78-114`) carries `coverMediaId` (positive safe integer, else undefined) and computes `hasImage` from the same choice (`:96`). The existing https + allowed-host check (`:956-965`) still applies.

## Constraints
- No backend change; no new dependency.
- Release: B3-FE-2 reaches production only after B3-BE-2 (migration 000028 + cover route) is deployed. Against an older backend `PUT /cover` answers 404 and the field shows "Cover could not be saved"; `cover_media_id` is absent, so previews behave as today.
- Design system: `Field`, `Radio`, `ResponsiveImage`, `Text`, `StatusBadge`-style text marker; Dawn: `StateHandoff` on the selected thumbnail under `useMotionPolicy`. Ledger rows for new files; `yarn coverage:design-system` clean.
- Interface copy in English. Never run Prettier over `scripts/seo`.

## Non-Goals
- Uploading a cover that is not in the post, cropping, focal points, alt text for the cover, changing the reader's lifted cover.

## States
| State | Behaviour |
|---|---|
| Loading candidates | Field with `Skeleton` thumbnails; the default option is usable |
| No candidates, no cover | Hint "Add an image to the post to choose a cover." |
| Thumbnail resolve failed | Option keeps its label with `MediaPlaceholder`; still selectable |
| Saving | Group disabled, polite status "Saving the cover" |
| Saved | Status "Cover saved."; preview updates |
| 404 Media not found | Previous choice restored; "That image is no longer in this post." and candidates reload |
| 404 Post not found | Same handling as the page's load failure (navigate to the profile, `PublishBlogPage.tsx:90-96`) |
| 400 | "Cover could not be saved." |
| 401 | Session flow signs out |
| 403 | "You can't change this post's cover." |
| Offline / timeout | "Cover could not be saved. Check your connection and choose again." |
| 429 (general write limiter; the cover route has no limiter of its own) | "Too many changes at once. Try again in {n} seconds." (`ApiError.retryAfterMs`); previous choice restored |
| Leaving the page mid-save | Request aborted; the server may still apply it, which the next visit shows |

## Proposed Copy
- Field label "Cover image"; hint "Shown on cards and when the post is shared. The reading page still opens with your first image."
- Options: "First image (default)", "Image {n}" (+ caption); marker "No longer in the post".
- External images note: "Images linked from other sites can't be the cover."
- Status: "Saving the cover", "Cover saved.".
- Errors as in States.

## Accessibility and Responsive
- One `radiogroup` named by the field label; arrow keys move between options; each option has a text label (no image-only names); thumbnails `alt=""` because the label names them.
- Status changes go to a mounted polite region.
- Thumbnails wrap in a grid: 2 columns at 320 px, 3 from `sm`, 4 inside the panel from `lg`; options keep a 44 px target.
- A human checks by eye: 320, 768, 1440 px with 0, 1, 8 and 20 candidates; light and dark; reduced motion; the publish preview switching cover; keyboard only.

## Acceptance Criteria
- [ ] AC1 — Candidates come from the Markdown's `media://` tokens in order, de-duplicated, plus a current cover no longer in the Markdown; external images excluded with the note.
- [ ] AC2 — Choosing sends `PUT /posts/{id}/cover` with the id or `null`, disables the group while pending, updates on 200 and restores on failure with the States copy.
- [ ] AC3 — The publish preview and full-record owner cards use `media://{cover_media_id}` when set; the reading page's lifted cover is unchanged.
- [ ] AC4 — Gateway social image follows `cover_media_id`, falls back to the first image, keeps the host check.
- [ ] AC5 — States, keyboard, names, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC6 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

# Plan: E0-FE-08 — Editor accepts WebP and GIF up to 10 MB

Bundle B0-FE-5 `editor-formats` (wave 1). Spec: `.omc/specs/deep-interview-e0-fe-08-editor-formats.md`. Ships only after E0-BE-03 is deployed.

## Requirements Summary
- Post images in the editor accept JPEG, PNG, WebP and GIF up to 10 MB each, today JPEG/PNG up to 5 MB (`src/config/crepe.config.ts:60-64`).
- The same check applies to the file picker, drag and drop, and paste. Client refusals and backend refusals use one message style that names the formats and the limit.
- Animated GIFs play in the editor preview and in the reader. Cover rule unchanged (first image).
- Avatar limits, the upload transport and image processing are unchanged.

## Acceptance Criteria
1. AC1 — WebP and GIF files up to 10 MB are accepted by picker, drag and drop, and paste; JPEG and PNG still work.
2. AC2 — A file over 10 MB or of another type is refused before upload with a message naming formats and limit.
3. AC3 — A backend refusal surfaces as a readable message, not a silent failure.
4. AC4 — An animated GIF plays in the editor preview and in the reader.
5. AC5 — Avatar upload behaviour is unchanged.
6. AC6 — `yarn test`, `yarn lint`, `yarn format`, `yarn build` pass.

## Implementation Steps
- [ ] 1. Config. In `src/config/crepe.config.ts:60-64` (`CREPE_CONFIG.upload`), set `maxFileSize: 10` and `allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif']`. (AC1)
- [ ] 2. One validator and one message, in `src/features/media/media.upload.ts`. Keep `isAllowedMediaUpload` (:3-4). Replace `getAllowedMediaTypeLabel` with a label map (`image/jpeg`->JPEG, `image/png`->PNG, `image/webp`->WebP, `image/gif`->GIF) and add:
  - `describePostMediaLimits(): string`, which returns "JPEG, PNG, WebP or GIF, up to 10 MB", derived from `CREPE_CONFIG`.
  - `postMediaRefusal(reason: 'type' | 'size', file?: File): string`, e.g. "This image can't be added. Use JPEG, PNG, WebP or GIF, up to 10 MB." For size, it prefixes "This image is 12.4 MB."
  - `validatePostMediaFile(file: File): string | null`, which checks size against `maxFileSize * 1024 * 1024` (inclusive at exactly 10 MB) and then type.

  (AC1, AC2)
  - Test `src/features/media/media.upload.test.ts` (rewrite the cases at :6-20):
    - `accepts %s` for jpeg, png, webp and gif. Move `cover.webp` from the rejected list to the accepted one.
    - `rejects %s with %s` for svg+xml, octet-stream, bmp and heic.
    - `accepts a file of exactly 10 MB`
    - `refuses a file over 10 MB with formats and limit in the message`
    - `refuses an unsupported type with formats and limit in the message`
- [ ] 3. Editor picker path. In `src/components/editor/CrepeEditor.tsx`, delete the closure `validateUploadFile` (:257-269, whose stale "JPEG, PNG, WebP, SVG" message is at :267). Extract the `ImageBlock.onUpload` body (:488-518) into a ref-stable `uploadImageFile(file): Promise<string>`. It throws `new Error(validatePostMediaFile(file))` before any network call. On any failure it shows the existing toast (`title: 'Upload failed'`, `description: mapMediaApiError(…)`), then rethrows. `onUpload` calls it. Crepe 7.18's picker is a plain `<input type="file" accept="image/*">` (`@milkdown/components` `src/__internal__/components/image-input.tsx:142-144`, from the Yarn cache), so the validator is the only type gate. (AC1, AC2)
- [ ] 4. Drag and drop, and paste. Verified in the Yarn cache: `@milkdown/crepe@7.18.0` sends files to `onUpload` only from that picker. It has no `handlePaste`/`handleDrop`, and `src/` has none either. Today a dropped or pasted image file is never uploaded.
  - Create `src/components/editor/plugins/imageFilePlugin.ts` with `createImageFilePlugin({ onFiles }): Plugin`, using `Plugin` from `@milkdown/prose/state`, a direct dependency.
  - `props.handlePaste` reads `event.clipboardData.files`. `props.handleDrop` reads `event.dataTransfer.files` and the drop position from `view.posAtCoords`.
  - When at least one file is present, it calls `onFiles(files, pos)` and returns `true`. Otherwise it returns `false`, so text and HTML paste are untouched.
  - In `CrepeEditor`, register it only when `!readOnly && CREPE_CONFIG.features.imageBlock`, via `crepe.editor.config((ctx) => ctx.update(prosePluginsCtx, (ps) => [...ps, plugin]))` (`prosePluginsCtx` from `@milkdown/core`) before `crepe.create()`.
  - `onFiles` runs each file through `uploadImageFile` (step 3). On success it inserts `schema.nodes['image-block'].create({ src: url })` at the drop position, or at the selection for paste. The node name is `image-block`, from components `src/image-block/schema.ts:6-8`. A refusal shows the same toast, and nothing is inserted.

  (AC1, AC2)
  - Test `src/components/editor/plugins/imageFilePlugin.test.ts`:
    - `hands pasted files to onFiles and claims the event`
    - `leaves a text-only paste to the editor`
    - `hands dropped files with the drop position`
    - `leaves a drop without files to the editor`
- [ ] 5. Backend refusals. In `src/features/media/media.api.ts` `mapMediaApiError` (:257-286):
  - 413 returns `postMediaRefusal('size')`, replacing the hard-coded "larger than 5MB" at :260.
  - 415 returns `postMediaRefusal('type')`, replacing :263.
  - 400 on upload returns the backend `error.message` when it is non-empty, else `postMediaRefusal('type')`.
  - Other statuses are unchanged.
  - `uploadPostMedia` (:288) and the multipart transport stay unchanged. The toast in step 3 keeps every refusal visible.

  (AC3)
  - Test `src/features/media/media.api.test.ts`:
    - `maps 413 to the size refusal naming formats and 10 MB`
    - `maps 415 to the type refusal naming formats`
    - `keeps the backend message for a 400`
- [ ] 6. GIF display, no variants. No production change is expected. Add regression tests for AC4:
  - `src/features/media/media.presentation.test.ts`: `keeps a variant-less GIF on its original URL with no srcset or sizes`. `getResponsiveImageAttributes` (media.presentation.ts:14-35) yields `src = source.url`, `srcSet`/`sizes` undefined, and `applyResponsiveMediaAttributes` (:49-67) removes any stale `srcset`.
  - `src/features/media/media.api.test.ts`: `resolves a GIF item with empty variants to its original URL`. `normalizeVariants` (:120-145) returns `[]`.
  - `src/features/blog/postSummary.presentation.test.ts`: `uses the original GIF as the cover src when there are no variants`, which covers `postCoverFrom` (:80-100).
  - Owner manual check: upload an animated GIF, and it animates in the editor and in `CrepePreview` (plain uploaded URL; `uploadPostMedia` caches `variants: []` at :326) and on `/blog/:id` (`BlogReaderFrame.tsx:193-203`).

  (AC4)
- [ ] 7. Dead path. `src/utils/imageUpload.ts` (`ImageUploadHandler`) has no importers (checked with grep). Point its `validateFile` (:69-85) at `validatePostMediaFile`, so no second message style survives. Deleting the file is left to the owner. (AC2)
- [ ] 8. Avatar unchanged. Do not touch `src/core/types/profile.types.ts:39-40`, `src/core/services/profile.service.ts:86-95` or `src/features/profile/components/ProfileHeaderCard.tsx:38`. Add `keeps avatar limits at JPEG/PNG and 5 MB` to `src/features/media/media.upload.test.ts`. It asserts `ALLOWED_AVATAR_MIME_TYPES` and `AVATAR_UPLOAD_LIMIT_BYTES`, and that the avatar constants do not reference `CREPE_CONFIG`. Before handoff, check that `git diff --stat` lists no profile/avatar file. (AC5)
- [ ] 9. Docs. In `docs/agent-guides/domain.md` Editor, add "post images: JPEG, PNG, WebP, GIF, up to 10 MB; picker, paste and drop share one validator; GIF/animated WebP have no variants". In `design-system/pages/editor.md`, add a refusal-message line if that doc lists upload copy. (AC2)
- [ ] 10. Gates: see Verification. (AC6)

## Files Touched
- src/config/crepe.config.ts
- src/features/media/media.upload.ts
- src/features/media/media.upload.test.ts
- src/features/media/media.api.ts
- src/features/media/media.api.test.ts
- src/features/media/media.presentation.test.ts
- src/features/blog/postSummary.presentation.test.ts
- src/components/editor/CrepeEditor.tsx
- src/components/editor/plugins/imageFilePlugin.ts (new)
- src/components/editor/plugins/imageFilePlugin.test.ts (new)
- src/utils/imageUpload.ts
- docs/agent-guides/domain.md
- design-system/pages/editor.md (only if it lists upload copy)

## Patterns to Follow
- Config-driven allowlist: src/features/media/media.upload.ts:1-6, with its test at src/features/media/media.upload.test.ts.
- Status-aware error mapping: `mapMediaApiError` at src/features/media/media.api.ts:257-286.
- Editor toast on failure: src/components/editor/CrepeEditor.tsx:509-517.
- Avatar validation, a separate copy of the same idea that stays untouched: src/design-system/patterns/account/identity.logic.ts:191-225.
- Variant-free fallback already handled: src/features/media/media.presentation.ts:19-28 and src/features/blog/postSummary.presentation.ts:58-100.

## Risks
- Paste of a copied web image carries both HTML and a file, and the plugin uploads the file instead of hot-linking the remote URL. Mitigation: this is intended, since the media becomes post-owned. Text-only paste is untouched (test in step 4).
- Multi-file drop runs sequential uploads, and a refusal of one must not drop the others. Mitigation: each file is handled independently, with one toast per refused file.
- Bandwidth: a 10 MB GIF has no resized variant, so as the first image it becomes the card and Home cover at full size (`postCoverFrom` falls back to the original). Mitigation: out of scope (spec keeps the cover rule). Flag it for E3.
- Upload deadline: `UPLOAD_REQUEST_TIMEOUT_MS = 60_000` (src/core/services/request-deadline.ts) needs about 1.4 Mbps for 10 MB. Mitigation: keep it, and note it in the PR.
- Shipping before E0-BE-03: the backend returns 413/415 for what the editor now allows. Mitigation: hold the merge until E0-BE-03 is deployed. Step 5 makes the failure readable anyway.
- Reduced motion: GIFs animate regardless of `prefers-reduced-motion`, which conflicts with "reading surfaces calm". See Open Questions.

## Verification
- `rtk yarn test src/features/media src/components/editor src/features/blog/postSummary.presentation.test.ts`
- `rtk yarn test`
- `rtk yarn lint`
- `rtk yarn format`
- `rtk yarn tsc --noEmit`
- `rtk yarn build` (shared config and editor changed)
- `yarn coverage:design-system` is not required: no design-system pattern changes.
- Owner, in the dev server: pick, drop and paste a WebP, a GIF and a JPEG under 10 MB (all accepted). An 11 MB PNG and an SVG are refused with the message. An animated GIF animates in the editor, the preview and the reader. The avatar upload still refuses WebP and anything over 5 MB.

## ADR
- Decision: one pure validator plus a message builder in `media.upload.ts`, derived from `CREPE_CONFIG`. A ProseMirror paste/drop plugin feeds the same `uploadImageFile` the picker uses.
- Drivers: the same limits on all three entry points (spec); one message style for client and backend refusals; minimal footprint, with no new dependency.
- Alternatives: (a) enable `@milkdown/plugin-upload`, rejected because it is not a direct dependency (it arrives only via `@milkdown/kit`), it adds a second upload/insert pipeline, and adding a dependency needs owner approval. (b) DOM `paste`/`drop` listeners on the editor root, rejected because they race ProseMirror's own handlers and cannot get the document position cleanly.
- Why chosen: the plugin uses direct dependencies (`@milkdown/prose`, `@milkdown/core`), and it is unit-testable without a browser.
- Consequences: paste and drop now upload where they silently did nothing before, which is a behaviour gain the author will notice.

## Open Questions
- E0-BE-03 refusal contract: does it use 413/415 only, or also 400/422 with a code? Step 5 assumes 413/415 plus a 400 with a message.
- Should animated GIFs pause under `prefers-reduced-motion` in the reader? The spec says they "play"; this is non-blocking, so leave them playing unless the owner says otherwise.


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- SCOPE CUT: file picker only. Paste and drag-and-drop upload nothing today; making them work is a new feature and moves to E3. Skip every step that adds the ProseMirror image-file plugin (`src/components/editor/plugins/imageFilePlugin.ts` and its wiring in `CrepeEditor.tsx`).
- Fix the editor message that lists SVG and the hardcoded "5MB" in `mapMediaApiError`.
- Refusal codes: the backend's existing too-large (413) and unsupported-type (415) responses.
- GIFs do not pause under reduced motion.
- A large GIF used as a cover loads at full size on cards: accepted for E0.

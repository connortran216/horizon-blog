# Spec: E0-FE-08 — Editor accepts WebP and GIF up to 10 MB

## Metadata
- Epic / Bundle: E0 / B0-FE-5 `editor-formats` (wave 1)
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations, mirroring the owner's answers for E0-BE-03.
- Ambiguity: not scored
- Depends on: E0-BE-03
- Status: pending approval

## Goal
An author can add WebP and GIF images to a post from the editor, up to 10 MB each, and sees a clear message when a file is refused.

## Decisions
- The editor's upload accepts JPEG, PNG, WebP and GIF, each up to 10 MB. Today it allows JPEG and PNG up to 5 MB (`src/config/crepe.config.ts:19-23`).
- Scope is the file picker, the only entry point that uploads today. Paste and drag-and-drop upload nothing in the current editor; enabling them is a separate feature in E3.
- Client checks are a courtesy; the backend remains the authority. A backend refusal is shown with the same message style as a client refusal.
- Refusal messages name the accepted formats and the limit.
- Animated GIFs display animated in the editor preview and in the reader, since the backend stores them unmodified.
- Cover selection is unchanged: the first image of the post is the cover, including when it is a GIF.

## Constraints
- Ships only after E0-BE-03 is deployed; otherwise the backend rejects what the editor now allows.
- Avatar upload limits are not changed.
- No change to how uploads are performed (multipart `POST /posts/{id}/media`).

## Non-Goals
- Choosing a cover image (E3).
- Image editing, cropping or compression in the browser.

## Acceptance Criteria
- [ ] AC1 — WebP and GIF files up to 10 MB are accepted by the file picker; JPEG and PNG still work.
- [ ] AC2 — A file over 10 MB or of another type is refused before upload with a message naming formats and limit.
- [ ] AC3 — A backend refusal surfaces as a readable message, not a silent failure.
- [ ] AC4 — An animated GIF plays in the editor preview and in the reader.
- [ ] AC5 — Avatar upload behaviour is unchanged.
- [ ] AC6 — `yarn test`, `yarn lint`, `yarn format`, `yarn build` pass.

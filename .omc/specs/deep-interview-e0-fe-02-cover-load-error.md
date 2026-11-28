# Spec: E0-FE-02 — Images must not report a false load failure

## Metadata
- Epic / Bundle: E0 / B0-FE-1 `home-polish`
- Type: brownfield
- Generated: 2026-11-28
- Interview: Round 0 confirmed by owner; remaining questions waived by owner ("no more interviews, follow your recommendations"). Decisions below are Claude's recommended answers.
- Ambiguity: not scored
- Status: pending approval

## Goal
The shared image component only shows its error state when the browser really failed to load the image. A lazy image whose decode attempt fails early keeps waiting and appears normally once it loads.

## Scope
One component: the design-system media primitive. Every surface that uses it (post cards, series, avatars, reader) inherits the fix.

## Root-cause hypothesis (to reproduce first)
- `src/design-system/components/media/ResponsiveImage.tsx:139-154` starts `createDecodeTask` for every image in the `loading` state.
- `createDecodeTask` (`src/design-system/components/media/mediaResolution.logic.ts`) calls `image.decode()` and maps any rejection to `onFailed`.
- `mediaState.logic.ts` moves `loading → error`; in `error` the `<img>` is unmounted, so a later successful load cannot recover.
- `decode()` rejects for lazy images that have not started loading and for images in a hidden or background document. Post cards are lazy (`PostCard.tsx:121`); the Signature cover is eager (`SignatureStory.tsx:105`) and was the only cover that rendered.

## Decisions
- Failure is defined by the element's `error` event (or a completed image with no intrinsic size). A rejected decode is not a failure; the image stays in `loading`.
- The decode path keeps its purpose: an image already complete from cache must still reach `ready` without a `load` event.
- Step one is a failing test that reproduces the sequence "lazy image, decode rejects, image then loads". If the test shows the hypothesis is wrong, stop and report instead of changing behaviour.

## Constraints
- No change to error copy, the retry control, or the visual states.
- Retry behaviour and `maxAttempts` unchanged.
- Gallery entries and existing media tests stay; design-system coverage stays green.
- Repo rules: Yarn only; the owner runs the dev server.

## Non-Goals
- Changing lazy/eager choices per surface.
- Image URL signing or caching (backend).

## Acceptance Criteria
- [ ] AC1 — A test reproduces the false failure on the current code before the fix.
- [ ] AC2 — Lazy image, decode rejects, image then loads: state goes `loading → ready`, never `error`.
- [ ] AC3 — An image already complete from cache reaches `ready` with no `load` event.
- [ ] AC4 — A real load error still shows the existing error message and retry control.
- [ ] AC5 — Error copy and visuals are unchanged; gallery entries intact.
- [ ] AC6 — `yarn test`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.
- [ ] After deploy, the owner opens Home in a background tab and confirms covers render (manual check, outside the automated gate).

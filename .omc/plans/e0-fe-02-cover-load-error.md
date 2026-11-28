# Plan: E0-FE-02 — Images must not report a false load failure

## Requirements Summary
- `ResponsiveImage` shows its error state only when the browser really failed (element `error` event, or a complete image with no intrinsic size).
- A rejected `decode()` is not a failure: the image stays `loading` and reaches `ready` on a later `load`.
- Keep the decode path's purpose: a cache-complete image reaches `ready` with no `load` event.
- Failing reproduction test first; if it disproves the hypothesis, stop and report.
- No change to error copy, retry control, visuals, retry behaviour or `maxAttempts`; gallery + DS coverage green.

## Acceptance Criteria
1. AC1 — A test reproduces the false failure on the current code before the fix.
2. AC2 — Lazy image, decode rejects, image then loads: state goes `loading → ready`, never `error`.
3. AC3 — An image already complete from cache reaches `ready` with no `load` event.
4. AC4 — A real load error still shows the existing error message and retry control.
5. AC5 — Error copy and visuals are unchanged; gallery entries intact.
6. AC6 — `yarn test`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.
7. After deploy, the owner opens Home in a background tab and confirms covers render (manual check, outside the automated gate).

## Hypothesis verdict (evidence)
- VERIFIED from code (code path): `ResponsiveImage.tsx:138-154` runs `createDecodeTask` while `loading`; `mediaResolution.logic.ts:108-112` maps any `decode()` rejection to `onFailed`; `mediaState.logic.ts:106-108` moves `loading -> error`; `imageMounted` (`mediaState.logic.ts:145-147`) is false in `error`, so the `<img>` (`ResponsiveImage.tsx:158-177`) unmounts and its `onLoad` (:175) can never fire; even if it did, `loaded` is ignored outside `loading` (:104). Retry remounts with a new key (:160) and the same race can repeat. Any early rejection is therefore terminal: confirmed.
- REFUTED/UNSUPPORTED by the HTML spec (WHATWG, fetched 2026-11-28, `#dom-img-decode`, `#dom-img-complete`): `decode()` rejects with EncodingError only if the document is not fully active, the current request is/becomes broken, the current request changes or is mutated, or decoding fails; otherwise it WAITS (no timeout) for "completely available". No lazy-specific rule: a deferred lazy image should stay pending, not reject. "Fully active" is about navigation/unload, not visibility: a background tab does not cause rejection per spec.
- `complete` (spec): true if no src/srcset, empty src, or current request completely available or broken with no pending request; a deferred lazy image is therefore `complete === false` (inference from the listed conditions).
- ASSUMPTION (unverified): the production trigger. Spec-compliant candidates: request mutation (responsive `srcSet`/`sizes` re-selection, src change) followed by a successful load; or a browser deviating from spec for lazy/background images. Only the manual AC (7) can confirm. The fix is mechanism-agnostic.

## Implementation Steps
- [ ] S1 Reproduce first (AC1, AC2): new `src/design-system/components/media/ResponsiveImage.decode.test.tsx`, `// @vitest-environment jsdom`, client render via `createRoot` + `act` (pattern BlogDetailPage.isolation.test.tsx:13-20; `IS_REACT_ACT_ENVIRONMENT` per Navbar.mobile.test.tsx:18). Before mount, `vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValue(new DOMException('', 'EncodingError'))` and define `complete=false`, `naturalWidth=0` on the prototype (restore in `afterEach`). Render `<ResponsiveImage src="/a.jpg" alt="Cover" loading="lazy" aspectRatio=... />` in ChakraProvider. Flush microtasks, assert `img` still in DOM and no "Try again" button; then set `complete=true`/`naturalWidth=1200` and `img.dispatchEvent(new Event('load'))`, assert placeholder live region gone and no error text.
  Test name: `'keeps waiting when decode rejects before a lazy image loads, then shows it'`. Run on current code: MUST FAIL (img unmounted, error shown). Record output. If it passes, STOP and report (spec gate).
- [ ] S2 Rewrite the unit test that encodes the old behaviour (AC2): `mediaResolution.test.ts:150` 'reports a decode failure' becomes two tests:
  `'waits for element events when decode rejects before the image is available'` (decode rejects, `complete:false` -> neither callback);
  `'treats a rejected decode on a complete image with no size as broken'` (`complete:true, naturalWidth:0` -> `onFailed`).
- [ ] S3 Add AC3 unit tests in `mediaResolution.test.ts` 'the decode task': keep :139 and :184 unchanged; add `'reports decoded when decode rejects but the image is already complete with a size'` (`complete:true, naturalWidth:1200`, decode rejects -> `onDecoded`).
- [ ] S4 Fix (AC2, AC3): `createDecodeTask` in `mediaResolution.logic.ts:103-124`. Extract the existing complete/naturalWidth check (:115-121) into a local `settleFromElement(image, onDecoded, onFailed)`; `onResolved` unchanged; `onRejected` calls `settleFromElement` reading the live element properties at rejection time: `complete && naturalWidth>0 -> onDecoded`, `complete && naturalWidth===0 -> onFailed('The image has no intrinsic size.')`, otherwise do nothing (element `load`/`error` events decide). Update the JSDoc (:94-102) to state a rejected decode is not a failure. No change to `mediaState.logic.ts`, `useMediaState.ts`, or `ResponsiveImage.tsx` JSX.
- [ ] S5 AC4 test in the new jsdom file: `'still shows the error message and retry after a real load error'` — decode pending (never settles), dispatch `error` on the img -> MediaError text (`MediaError.tsx:37-39`) and "Try again" button (`ResponsiveImage.tsx:197`) present. Also AC3 integration: `'reaches ready for a cached image with no load event'` (decode resolves; no event dispatched -> image visible, no placeholder).
- [ ] S6 AC5: confirm `git diff` touches no copy/visual file (`MediaError.tsx`, `MediaRetry.tsx`, `MediaPlaceholder.tsx`, `ResponsiveImage.tsx`, gallery entries unchanged); existing `media.render.test.tsx` and `mediaState.test.ts` pass unmodified; ResponsiveImage gallery entry (`gallery/registry.ts:492`) untouched.
- [ ] S7 Run full Verification (AC6). AC7 is the owner's manual check after deploy: list it in the handoff.

## Files Touched
- src/design-system/components/media/mediaResolution.logic.ts (modify `createDecodeTask` + JSDoc)
- src/design-system/components/media/mediaResolution.test.ts (rewrite :150 test, add tests)
- src/design-system/components/media/ResponsiveImage.decode.test.tsx (new)

## Patterns to Follow
- decode fakes as plain objects: mediaResolution.test.ts:139-216 (`DecodableImage`, `flush()`)
- jsdom client render: src/features/blog/pages/BlogDetailPage.isolation.test.tsx:1-20
- `guardAsync` disposal semantics: src/design-system/motion/lifecycle.logic.ts:219-241
- existing no-decode fallback rules to reuse: mediaResolution.logic.ts:115-121

## Risks
- Rewriting :150 looks like deleting coverage of corrupt images. Mitigation: corrupt data still fails via element `error` or via `complete && naturalWidth===0` at rejection; test S2b covers it.
- A rejection when the image later neither loads nor errors leaves `loading` forever. Acceptable: same as any in-flight image; the element events are authoritative and the spec's waits have no timeout either.
- jsdom has no real `decode`/`complete`: prototype stubs must be restored in `afterEach` to avoid leaking into other files (vitest isolates per file; still restore).
- Decode rejection after `load` already fired: `loaded` moved to `ready`; disposer runs on status change (deps `state.status`), so the late rejection is ignored (`guardAsync`). No regression.
- Coverage script may rewrite a date-only report line; revert it.

## Verification
- `rtk yarn test src/design-system/components/media` (S1 run before S4 must fail; after S4 green)
- `rtk yarn test`
- `rtk yarn lint`
- `rtk yarn format`
- `rtk yarn tsc --noEmit`
- `rtk yarn coverage:design-system` (revert date-only report change if any)
- `rtk yarn build`

## ADR
- Decision: change only `createDecodeTask`'s rejection branch to fall back to the element's `complete`/`naturalWidth`, else wait for element events.
- Drivers: spec says failure = element `error`; keep cache-complete path; smallest blast radius (one primitive, all surfaces inherit).
- Alternatives: (a) reducer change letting `error -> ready` on `loaded` (useless: img is unmounted in `error`); (b) keep img mounted in `error` (changes visuals, AC5 risk); (c) drop `decode()` and use `complete` polling (loses the honest fade on large photos).
- Why chosen: fixes the terminal-error path without touching the state machine, visuals or retry.
- Consequences: `decode()` rejection reasons no longer surface as `reason` diagnostics; the `error` event's reason is used instead.

## Open Questions
- Spec says decode() does not reject for deferred lazy images or background tabs; the real-browser trigger is unconfirmed. Proceed if S1 reproduces the code-level defect (it is mechanism-agnostic), or does the owner want the browser trigger identified first?


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- Proceed once the test reproduces the code-level defect. The browser trigger is unconfirmed: the HTML spec does not make `decode()` reject for a background tab, so this ticket is hardening, not a confirmed reader-facing fix. Do not claim otherwise in the commit or PR text.

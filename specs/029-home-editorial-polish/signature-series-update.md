# Signature and Series update - 2026-11-25

Owner approved implementation of only Signature and Series from the reviewed prototype. No hero/motion-policy, article-copy, PostCard or backend changes. Existing dirty work remains preserved.

## Plan and acceptance
1. Add opt-in Signature coverFit; Home uses contain in the existing 16:10 plate. Title, metadata, links and PointerLight unchanged.
2. Home Series cards hide Updated date, retain author and add a decorative spine using existing tokens. Other card consumers retain defaults.
3. Above-rail Home controls display the current position and total plus a measured viewport-progress line. Existing native scroll, keyboard, drag suppression and polite announcement remain intact. Default overlay rails unchanged.
4. Add regression checks for opt-in/default rendering and progress boundaries. Update gallery examples and Home contract.
5. Run targeted tests, lint/types and final build. Inspect local preview with real data if reachable. No commit/push/deploy.

## Evidence
Implemented opt-in cover fit, Home-only author/spine card presentation, visible position and measured progress, plus gallery examples.

Validation on 2026-11-26:
- 241 tests passed across Home, posts, Series and gallery (14 files).
- ESLint passed; production build passed (includes TypeScript). Existing large-chunk advisory remains.
- Browser gallery: complete-artwork Signature computes object-fit contain; Home Series has no Updated dates, retains authors, and both controls measure 44x44.
- Local frontend preview runs from B3 on localhost:5173. Live Home data did not resolve during the check; component verification uses gallery fixtures.
- Gallery emitted unrelated existing PostMetadata DOM-nesting and CommentThread prop warnings; no changes made outside approved scope.
- The release packages Signature and Series on top of main.

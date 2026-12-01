# Spec: E2-FE-03 — Author block at the end of a post, with Follow and a "write on Horizon" line

## Metadata
- Epic / Bundle: E2 / B2-FE-2 `follow-ui` (wave 1), after E2-FE-02 in the same bundle
- Type: brownfield
- Base: `epic-horizon-e2` @ `4801343` plus E2-FE-02
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E2-BE-02 (`follower_count` on `GET /users/{id}/public-profile`, follow routes), E0-BE-04 (`/posts/summaries` by author, already used by the author page)

## Goal
A reader who reaches the end of a post meets its author: portrait, name, bio, follower count, the Follow button from E2-FE-02, up to two more of the author's posts, and one line inviting them to write on Horizon. This answers roadmap item U6 ("no invitation at the end of a post except comment and share", `ROADMAP.md:41`, `:142`).

## Decisions
- **Region:** a new `authorBlock` region of the reader (the existing `author` element already means the byline in `metadata`, `reader.logic.ts:375-410`), after `feedback` and before `discussion`, so it follows reactions/share and precedes comments. `readerRegions` (`src/design-system/patterns/reader/reader.logic.ts:358-367`) and the `ReaderFrame` slots (`src/design-system/patterns/reader/ReaderFrame.tsx:57-61,273-276`) get `authorBlock` in that place; `isAfterProse` stays true for it. The order is attributed to `DESIGN.md` (`reader.logic.ts:356-357`), which is updated too. This changes a design-system pattern on purpose and is listed under Open Questions.
- **Data:** `PublicPostOwner` has only `id`, `name`, `avatar_url` (`src/core/types/blog.types.ts:69-73`), so the block loads `getPublicAuthorProfile(id)` (bio, avatar, `follower_count`) and `getPublicAuthorPosts(id, 1, 3)` (`src/core/services/blog.service.ts:338-343`), drops the current post, keeps two. Both requests start after the article has loaded and are ignored after unmount; the follow state comes from E2-FE-02's store, so the header button and this one stay equal.
- **Two more posts:** included, as the roadmap row describes (`ROADMAP.md:142`); the ticket line does not mention them (Open Question with recommendation "include"). Rendered as compact `PostRow`s; none when the author has no other published post.
- **Write line:** one sentence with a link to `writeEntryPath({ signedIn, canWrite })` (`src/app/layouts/navbar.logic.ts:64-66`): `/blog-editor` for writers, `/write` for everyone else, the same rule as the header "Write".
- **Hidden cases:** no block when the owner id is missing or out of range; on the owner's own post the block shows without the Follow button (the reader still sees how readers see them) — the write line is kept. If the public profile request fails the block renders from the post's owner (name, avatar) without bio, count or posts, never an error over the article. The two-posts request failing just hides the list.
- **Order inside the block:** `AuthorIdentity` (`src/design-system/patterns/posts/AuthorIdentity.tsx`) linking to the author page via `getAuthorArchivePath` (`src/features/blog/blog.utils.ts:68-77`), bio, "N followers", Follow, then "More from {name}", then the write line. Links only through the shared helpers (`toPublicAuthorPath`, `toPublicPostPath`); the author-path guard test (`src/core/utils/public-author-code.test.ts:230-236`) covers it.

## Constraints
- No backend change. Release with B2-FE-2, after B2-BE-2 is deployed.
- Design system: `ReaderFrame` new slot, `AuthorIdentity`, `PostRow`, `ActionLink`, `Text`, `Heading`, `Surface`/`Divider`; Dawn `Reveal` on entry (off under reduced motion). New files and the changed pattern get ledger/gallery coverage.
- Interface copy in English.

## Non-Goals
- Author directory, related-post changes, comments, share, follower lists.

## States
| State | Behaviour |
|---|---|
| Article loading / missing / failed | No block |
| Profile loading | Block with name and avatar from the post owner; bio and count as `Skeleton` lines |
| Profile loaded | Full block |
| Profile failed | Name and avatar only; Follow still works |
| Other posts loading | Two `Skeleton` rows |
| No other posts / request failed | "More from" list absent |
| Guest | Follow is the sign-in link (E2-FE-02) |
| Own post | No Follow; rest shown |
| Older backend (no `follower_count`) | Count line absent |

## Proposed Copy
- Eyebrow "Written by"; heading = author name (h2).
- Count "{n} followers" / "1 follower".
- List heading "More from {name}".
- Write line: "Have something to say? Write on Horizon." with the link text "Write on Horizon".
- Bio absent: nothing (no placeholder).

## Accessibility and Responsive
- The block is a `section` labelled by its heading; the author name is an h2 below the page's h1 and above "Comments".
- Follow button rules from E2-FE-02 (aria-pressed, mounted status region, 44 px).
- Links are 44 px targets; the two rows stack at every width.
- A human checks by eye: end of a long post at 320, 768, 1440 px, light and dark; with and without bio; with 0, 1, 2 other posts; reduced motion.

## Acceptance Criteria
- [ ] AC1 — The reader shows the block between reactions and comments, in the region order the design-system test asserts.
- [ ] AC2 — It shows name, avatar, bio, follower count, Follow (not on your own post), up to two other posts (never the current one) and the write line with the right destination per viewer.
- [ ] AC3 — Failure of either request degrades as in States, never an error over the article; responses after unmount are ignored.
- [ ] AC4 — Follow here and in the header share one state.
- [ ] AC5 — Landmarks, heading order, 44 px, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC6 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

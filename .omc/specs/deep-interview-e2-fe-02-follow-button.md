# Spec: E2-FE-02 — Follow button on the post header and the author page, follower count

## Metadata
- Epic / Bundle: E2 / B2-FE-2 `follow-ui` (wave 1), with E2-FE-03 and E2-FE-04; this ticket first
- Type: brownfield
- Base: `epic-horizon-e2` @ `4801343` (E0 + E1 merged)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E2-BE-02 (`POST`/`DELETE`/`GET /users/{id}/follow` -> `{user_id, following, follower_count}`; 429 on POST/DELETE per IP, burst 10, 1 token / 3 s, `Retry-After`; `follower_count` on `GET /users/{id}/public-profile`)

## Goal
A reader follows the author of the post they are reading, from the post header, or from the author's page, where the follower count is shown to everyone. The button answers at once and corrects itself if the server disagrees. A guest who clicks it signs in and comes back to the same page with the button ready. Nobody sees a Follow button for themselves.

## Decisions
- **One follow state per author per page view.** A small store in `src/features/follow` (`useSyncExternalStore`, keyed by user id) holds `{ following, followerCount, status }`. The header button, the author page and E2-FE-03's end-of-post block all read it, so two buttons for the same author never disagree, and `GET /users/{id}/follow` is sent once per author per page view, only for a signed-in viewer. The store is cleared on sign-out.
- **Optimistic with rollback.** A click flips `following` and the count by one at once, sends POST or DELETE, then takes `following` and `follower_count` from the response (authoritative). On failure it restores the previous state. While a request is in flight the button is `aria-busy` and ignores clicks, so no two requests for one author race (the backend is idempotent anyway, E2-BE-02 D4).
- **429:** rollback, inline message, the button stays disabled for `ApiError.retryAfterMs` (`src/core/services/api.service.ts:11-27`) or 3000 ms when absent (one token per 3 s), the same pattern the navbar search uses (`src/features/search/search.logic.ts:26-33`). No automatic retry.
- **Other failures:** 401 after the API's own refresh (`api.service.ts:92-115`) -> rollback, the session flow signs out; 404 -> rollback and "This writer is no longer on Horizon."; 400 self-follow cannot happen (button hidden) and is treated like an error; network/timeout/abort -> rollback and a retry message.
- **Never yourself:** the button is not rendered when the viewer's `user.id` equals the author id (post owner id from `getPostAuthorId`, `src/features/blog/blog.utils.ts:65-66`; author page id from `useAuthorArchive`, `src/features/authors/useAuthorArchive.ts:138`). It is also not rendered when the author id is unknown or out of range.
- **Guest:** the button reads "Follow" and is a real link to `/login` carrying `state.from` = current `pathname + search + hash`. `/login` already sends the reader back to `from` for password sign-in (`src/features/auth/pages/LoginPage.tsx:97,135-136`), through Google SSO (`buildGoogleSsoStartUrl(redirectTo)`, `:97-100`, normalised by `normalizeRedirectTo`, `src/features/auth/utils/googleSso.ts:3-20`) and through email verification (`:139-143`). Back on the page the button shows the real state; **no automatic follow** (binding recommendation). `ProtectedRoute` keeps only `pathname` (`src/components/ProtectedRoute.tsx:29`), so this flow does not reuse it.
- **Post header placement:** in the opening metadata row of `BlogReaderFrame`, after "View archive" (`src/features/blog/components/BlogReaderFrame.tsx:338-381`), as a quiet small button. The design system maps the `author` element to `metadata` (`src/design-system/patterns/reader/reader.logic.ts:375-410`) and forbids only reactions and share there (`:386-397`); Follow is an action about the author, not feedback on the article, so a new `follow` element mapped explicitly to `metadata` keeps the guard test meaningful. `BlogReaderFrame` gets an optional `authorAction` prop; `ProfileBlogDetailPage` (owner preview) passes nothing.
- **Author page:** `AuthorArchiveHero` (`src/features/authors/components/AuthorArchiveHero.tsx:27-58`) gets a "Followers" stat beside "Published" from `follower_count` and the Follow button in `actions` before "Browse all blogs". The file's comment about the removed invented counts (`:9-12`) is rewritten: the count is real now.
- **Count source and freshness:** `PublicAuthor` (`src/core/types/blog.types.ts:141-146`) gains `follower_count?: number`; the repository maps a non-negative integer or leaves it undefined (older backend: no stat shown). The public profile is cached in the repository (`src/core/repositories/blog.repository.ts:898-915`, TTL `:138-148`); the store value wins over the cached profile for the same id, and a follow/unfollow drops that cache key so a later visit refetches.
- **Count format:** full integers with grouping, no compact "1.2k" (`toLocaleString('en-US')`), "1 follower" / "N followers" via `pluralise` (`src/design-system/patterns/posts/content.logic.ts:256`).
- No follower lists, no following counts (E2-BE-02 D6).

## Constraints
- No backend change.
- Release: B2-FE-2 reaches production only after B2-BE-2 (E2-BE-02 and E2-BE-06, migration 000026) is deployed. Against an older backend POST/GET answer 404 and every click rolls back with an error, so this ordering is required, not cosmetic.
- Design system: `Button` (quiet / secondary), `ActionLink`, `ProfileHeader` stats and actions, `Text`; motion `PressFeedback`/`StateHandoff` under the motion policy only. New files get ledger rows; the `reader.logic.ts` change gets its test and gallery note.
- Interface copy in English.

## Non-Goals
- End-of-post author block (E2-FE-03), analytics count (E2-FE-04), notifications, follower lists, following counts, following topics or series, auto-follow after sign-in.

## States
| State | Behaviour |
|---|---|
| Guest | "Follow" link to sign-in with `from`; count visible on the author page |
| Signed in, state loading | Button shown disabled with "Follow" and `aria-busy`; no layout shift |
| Not following | "Follow" (secondary) |
| Following | "Following" (quiet); `aria-pressed=true`, name unchanged |
| In flight | `aria-busy`, clicks ignored, label already shows the new state |
| 429 | Rolled back; "Too many follow changes. Try again in N seconds."; disabled for the wait |
| 404 | Rolled back; "This writer is no longer on Horizon."; button disabled |
| 401 | Rolled back; session flow signs out; button becomes the guest link |
| Network / timeout / abort | Rolled back; "Couldn't update. Try again." |
| GET state fails | Button shows "Follow" enabled; a click POSTs and the response corrects it |
| Own post / own author page | No button |
| Author id unknown | No button |
| Older backend (no `follower_count`) | No Followers stat |

## Proposed Copy
- Button: visible "Follow" / "Following"; one stable accessible name "Follow {name}" with `aria-pressed` carrying the state (the visible label is not part of a changing name, so it is not announced twice); guest link name "Sign in to follow {name}".
- Live status after success: "You follow {name}." / "You unfollowed {name}."
- Errors: "Too many follow changes. Try again in {n} seconds." / "This writer is no longer on Horizon." / "Couldn't update. Try again."
- Author stat: label "Followers", value "{n}"; spoken "{n} followers" (singular "1 follower").

## Accessibility and Responsive
- One `button` with a stable `aria-label` "Follow {name}" and `aria-pressed` reflecting `following`; the visible text changes, the name does not; 44 px target.
- A `role="status"` region next to the button is mounted on first render and only its text changes (success and error messages), so the announcement fires.
- Focus never moves on click; after a guest returns, focus lands on `main` as on any navigation.
- Header row wraps at 320 px: the button drops to its own line inside `Metadata` rather than squeezing the date.
- A human checks by eye: reader header and author hero at 320, 681, 768, 1001, 1440 px; light and dark; reduced motion (no press animation); keyboard toggle with Space/Enter; VoiceOver hears the status once.

## Acceptance Criteria
- [ ] AC1 — Signed-in non-owner sees Follow on the post header and the author page; owner and unknown-author cases render none; guest sees a link to `/login` whose `state.from` is the full current path with search and hash.
- [ ] AC2 — After password sign-in the reader lands on that path (search and hash kept) with the button showing the real state, and no POST is sent on mount. Google SSO (`buildGoogleSsoStartUrl`/`parseOAuthCallbackFragment`, `src/features/auth/utils/googleSso.ts:22-37`) and email verification (`LoginPage.tsx:139-143`, `rememberReturnDestination` in `RegisterPage.tsx:140`) carry the same value, but whether `?`/`#` survive the backend round trip is checked by the owner, not by a test.
- [ ] AC3 — Click flips state and count immediately, sends exactly one POST/DELETE, then shows the server's `following`/`follower_count`; clicks during flight are ignored; two buttons for one author stay equal.
- [ ] AC4 — Failures roll back: 429 disables for `retryAfterMs` (default 3000 ms) with the message; 404, 401, network each behave as in States.
- [ ] AC5 — Author page shows "Followers" from `follower_count` for everyone, omits it when absent, and the value after a follow is the server's (no stale cache).
- [ ] AC6 — `GET /users/{id}/follow` is sent at most once per author per page view and never for a guest.
- [ ] AC7 — Keyboard, names, live status, 44 px, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC8 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

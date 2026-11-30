# Spec: E2-FE-05 — Notification bell, `/notifications` page, unread count every minute

## Metadata
- Epic / Bundle: E2 / B2-FE-3 `notification-bell` (wave 2, alone)
- Type: brownfield
- Base: `epic-horizon-e2` after B2-FE-1 and B2-FE-2 are merged
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E2-BE-03 (`GET /notifications?limit&before` -> grouped items `{id, type, read, created_at, actor_count, actors[], post, comment}` + `pagination {limit, has_more, next_before}`; `GET /notifications/unread-count` -> `{unread_count}` 0-100, 100 = "100 or more", 429 per user burst 10 then 1 token / 10 s; `POST /notifications/{id}/read` and `POST /notifications/read-all {up_to_id?}` -> `{marked}`), E2-BE-04 (rows actually produced)

## Goal
A signed-in reader sees how many notifications are unread on a bell in the header, refreshed about once a minute while the tab is visible, and reads them on `/notifications`: grouped items ("Minh and 3 others commented on ..."), opened with one click (which marks the item read), with "Mark all as read" and older items on demand.

## Decisions
- **Count store:** `NotificationCountProvider` in `src/features/notifications`, mounted in `App.tsx` inside the auth and language providers (`src/App.tsx:22-23`). It owns one poller per tab and exposes `{ count, status, markedOne(), markedAll() }` to the bell, the mobile menu and the page.
- **Polling rules:** runs only while `status === 'authenticated'` and `document.visibilityState === 'visible'`. First request on sign-in/load; then every 60 s from the last answer. On becoming visible, poll at once only if 60 s have passed since the last answer, else wait the remainder (never one request per visibility flip). Each request has an `AbortController` (`signal`, `src/core/services/api.service.ts:118-143`); hiding the tab, signing out or unmounting aborts it. 429: next poll after `max(60 s, retryAfterMs)` (`api.service.ts:11-27`). Other failures: the last count stays, next poll after 60 s, 120 s, 240 s ... capped at 10 min, reset by a success. 401: stop; the session flow signs out. Sign-out sets the count to 0 and stops.
- **Mark-read never triggers a count request** (the bucket is per user across tabs, E2-BE-03 D12): marking one unread item decrements locally (not below 0, and not from 100, which means "100 or more"); "Mark all as read" sets 0 locally. The next scheduled poll corrects either.
- **Badge:** 0 -> no badge; 1-99 -> the number; 100 -> "99+".
- **Bell placement:** an `IconButton` link to `/notifications` in the header's right group from `sm`, after Write and before the account menu (`src/app/layouts/Navbar.tsx:344-376`). Below `sm` there is no bell in the bar: the menu button shows an unread dot and the mobile menu gets a "Notifications" link with the count first in its nav (`Navbar.tsx:399-408`). Guests see nothing new.
- **Header room (binding: prefer existing menus over hiding links):** for signed-in readers from `sm` up the language order control moves from the bar (`Navbar.tsx:346`, `src/app/layouts/LanguagePriorityMenu.tsx:33-44`) into the account menu (`src/app/layouts/UserMenu.tsx:50-112`) as the same radio group. The bell (44 px + 12 px gap) then costs exactly what the language button freed, so the signed-in bar is never wider than today's guest bar, which E1 already fits (About hidden `sm`-830 px via `navAbout`, `src/theme/tokens/primitives.ts:265-270`, `Navbar.tsx:66-70`; Contact from `lg`; language label from `xl`). Guests keep everything as today. Below `sm` the language order stays in the mobile menu for everyone (`Navbar.tsx:409-411`). This is a visible change and is an Open Question.

| Width | Guest (unchanged) | Signed in (after this ticket) |
|---|---|---|
| 320 | menu, brand icon, theme toggle, Sign in | menu (unread dot), brand icon, theme toggle, Write (writers only), account; bell and language order inside the mobile menu |
| 681 | brand, Home, Blog, search, language (icon), theme, Write, Sign in | brand, Home, Blog, search, theme, Write, bell, account (language order in the account menu) |
| 768 | as 681 | as 681 |
| 831 | + About | + About |
| 1001 | + Contact | + Contact |
| 1169 | + language label | unchanged from 1001 (no language button in the bar) |
| 1440 | as 1169 | as 1001 |

- **Page `/notifications`:** behind `ProtectedRoute` (no permission beyond sign-in; the backend requires `profile:manage:self`, which every role holds). First page `limit=20`; "Show older" loads `before=next_before` and appends (the comments section's "Load more" is the precedent, `src/features/comments/components/CommentSection.tsx:203`); no page numbers (the API is cursor-based). Focus moves to the first newly loaded item.
- **Item rendering by type** (actors are `id`, `name`, optional `avatar_url` only, E2-BE-03 D11):
  - `post_published`: "{A} published {title}" -> `toPublicPostPath(post.id)` (`src/core/utils/public-post-code.mjs:35`).
  - `post_comment`: "{A} [and N others] commented on {title}" -> post path + `#comments` (`CommentSection.tsx:76`).
  - `comment_reply`: "{A} [and N others] replied to your comment on {title}" -> post path + `#comments`.
  - `new_follower`: "{A} [and N others] followed you" -> the first actor's page via `toPublicAuthorPath(id, name)` (`src/core/utils/public-author-code.mjs:93`).
  - "and N others" uses `actor_count - 1`; up to three avatars.
  - `post: null` for a post type: the sentence ends "on a blog that is no longer available" and the item is not a link (it can still be marked read). An actor id the helper refuses (`public-author-code.test.ts:170`) renders the name without a link. Unknown `type`: the item is skipped.
  - Notifications carry no topic, so no topic link is built; every link goes through the shared helpers (guard tests `src/core/utils/public-author-code.test.ts:230`, `src/core/utils/public-topic-path.test.ts:115`).
- **Open = mark read:** activating an unread item's link sends `POST /notifications/{id}/read` (fire and forget, not awaited before navigating) and marks it read locally. 404 (already gone) is ignored.
- **Mark all:** `POST /notifications/read-all {"up_to_id": <newest loaded id>}` so anything that arrived after the page was drawn stays unread (E2-BE-03 D8); older unread items not yet loaded are marked too (ids below). Enabled when a loaded item is unread or the count is above 0.
- **Time:** relative ("5 minutes ago", "yesterday") from `created_at` with `Intl.RelativeTimeFormat('en')`, the absolute date in `<time dateTime>`.
- **SEO gateway:** `/notifications` added to `PRIVATE_PATHS` (`scripts/seo/urls.mjs:68-78`) -> `noindex-nofollow`, no canonical.

## Constraints
- No backend change.
- Release: B2-FE-3 reaches production only after B2-BE-3 (E2-BE-03, migration 000027) and B2-BE-4 (E2-BE-04) are deployed. Against an older backend the count answers 404 and the poller backs off silently; the page would show its error state.
- Design system: `IconButton`, `ActionLink`, `Button`, `StatusBadge`-style count (text, never colour alone), `AuthorIdentity`, `EmptyState`, `ErrorState`, `RetryAction`, `PageLoading`, `Skeleton`, Chakra `Menu` (as `UserMenu`). Dawn: `Reveal` for new items, `StateHandoff` read/unread, both under the motion policy. Ledger rows for every new file; `design-system/pages/notifications.md` added.
- Interface copy in English.
- Never run Prettier over `scripts/seo`.

## Non-Goals
- Browser push, email, per-type settings, deleting notifications, a dropdown preview under the bell, follower lists.

## States
| State | Behaviour |
|---|---|
| Guest | No bell, no polling; `/notifications` redirects to `/login` with `from` |
| Count unknown (first load) | Bell without badge |
| Count 0 / 1-99 / 100 | No badge / number / "99+" |
| Tab hidden | No requests; resumes as above |
| 429 on count | Badge keeps last value; next poll after `max(60 s, retryAfterMs)` |
| Count failure / offline | Badge keeps last value; backoff to 10 min |
| Sign-out | Badge gone; polling stopped; in-flight aborted |
| Page loading | `PageLoading` |
| Page empty | `EmptyState` |
| Page error / offline | `ErrorState` + Try again |
| 429 on list | Message with the wait; Try again enabled after it |
| Show older loading / failed | Button busy / inline error with Try again; loaded items stay |
| Item with `post: null` | Plain text, no link |
| Mark all failing | Items stay unread; inline error |

## Proposed Copy
- Bell name: "Notifications" / "Notifications, 3 unread" / "Notifications, more than 99 unread". Badge "3" / "99+".
- Menu button name below `sm` with unread: "Open menu, 3 unread notifications".
- Mobile menu link: "Notifications" with "(3)" / "(99+)".
- Count live region, only when the count rises: "You have {n} unread notifications." (99+ -> "more than 99").
- Page: eyebrow "Your account", h1 "Notifications", lead "Updates from writers you follow and replies to your writing. Older than 90 days are removed."
- Buttons: "Mark all as read", "Show older", "Try again".
- Sentences: "{A} published {title}" / "{A} commented on {title}" / "{A} replied to your comment on {title}" / "{A} followed you"; with others: "{A} and {n} others ..." ("and 1 other"); missing post: "... on a blog that is no longer available".
- Unread marker (visually hidden): "Unread".
- Empty: subject "notifications", next action "When writers you follow publish, or someone replies to you, it shows up here." link "Browse blogs".
- Errors: "Notifications couldn't load." / "Too many requests. Try again in {n} seconds." / "We couldn't mark these as read. Try again."
- Account menu group legend (signed in, from `sm`): "Language order".

## Accessibility and Responsive
- Bell: a link (`a`) with the name above; the badge is `aria-hidden` (the name carries the count); 44 px.
- A polite live region is mounted with the bell and only fills when the count rises; never on every poll.
- Page: `main` h1, list `ul` of `li`; each item one link (no nested interactive controls); unread items carry visually hidden "Unread" and a non-colour marker; "Mark all as read" announces "Marked {n} as read" through a mounted status region.
- Keyboard: Tab through items; Show older keeps focus order; account menu radio group keyboard as Chakra `Menu`.
- A human checks by eye: header at 320, 681, 768, 831, 1001, 1169, 1440 px for guest and signed-in writer/non-writer (nothing wraps or overlaps), badge "99+" at 681, page in light and dark, reduced motion, VoiceOver for the bell name and the rise announcement.

## Acceptance Criteria
- [ ] AC1 — Poller: first request on sign-in, then 60 s cadence only while visible and signed in; visibility return polls only after 60 s; 429 waits `max(60 s, retryAfterMs)`; errors back off to 10 min; sign-out/hidden/unmount abort and stop.
- [ ] AC2 — Badge rules 0 / 1-99 / 100 -> "99+"; names and the rise announcement as in Copy.
- [ ] AC3 — Header layout per width table for guest and signed-in; language order in the account menu for signed-in from `sm`; guest header unchanged; mobile menu link and unread dot below `sm`.
- [ ] AC4 — Page lists grouped items with sentences, avatars, relative time and links from the shared helpers; `post: null` handled; unknown types skipped; Show older appends via `before`.
- [ ] AC5 — Opening an unread item marks it read once and decrements locally; Mark all sends `up_to_id` of the newest loaded item and sets the count to 0 locally; neither requests the count.
- [ ] AC6 — `/notifications` is private in the gateway (`noindex-nofollow`) and behind `ProtectedRoute` in the app.
- [ ] AC7 — States table, keyboard, names, 44 px, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC8 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

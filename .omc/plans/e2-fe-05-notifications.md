# Plan: E2-FE-05 — Notification bell, `/notifications`, unread count every minute

Spec: `.omc/specs/deep-interview-e2-fe-05-notifications.md`. Bundle B2-FE-3 `notification-bell` (wave 2), one ticket, merged first in wave 2 (critical path B2-BE-2 -> B2-BE-4 -> B2-FE-3). Contract: E2-BE-03 API Contract. Line numbers are on `epic-horizon-e2` @ `4801343`; B2-FE-1 lands first and touches `Navbar.tsx`, `App.tsx` and the language-order components.

## Requirements Summary
- Notifications API client (list, count, mark one, mark all) with abort signals.
- `NotificationCountProvider`: visible-and-signed-in polling every 60 s, 429/err backoff, local updates after mark-read.
- Bell link from `sm` (signed in), unread dot + mobile menu link below `sm`; language order moves into the account menu for signed-in readers from `sm`.
- `/notifications` page: grouped items, links from shared helpers, Show older, mark read, mark all.
- Gateway: `/notifications` private.

## Acceptance Criteria
1. AC1 — Polling rules.
2. AC2 — Badge and names.
3. AC3 — Header layout per width.
4. AC4 — Page list, links, null post, Show older.
5. AC5 — Mark one / mark all, local count.
6. AC6 — Private in gateway and app.
7. AC7 — States and accessibility (owner by eye).
8. AC8 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. API and mapping (AC4, AC5). `src/features/notifications/notifications.types.ts` (new): `ApiNotificationGroup` exactly as the contract and `NotificationItem` (`id`, `type`, `read`, `createdAt`, `actorCount`, `actors {id; name; avatarUrl?; href?}`, `post {id; title; href} | null`, `commentAnchor?: '#comments'`). `notifications.api.ts` (new): `listNotifications({ limit, before, signal })` (only `before` when defined), `getUnreadCount({ signal })`, `markRead(id)`, `markAllRead(upToId)` (`{ up_to_id }` only when a positive integer). `notifications.service.ts` (new): maps groups; post `href` = `toPublicPostPath(post.id)` (`src/core/utils/public-post-code.mjs:35`), comment types add `#comments` (`src/features/comments/components/CommentSection.tsx:76`); actor `href` = `toPublicAuthorPath(id, name)` (`src/core/utils/public-author-code.mjs:93`) or none when it throws; unknown types dropped; `unread_count` clamped 0-100. Tests `notifications.service.test.ts`: `maps a grouped comment notification with its actors and link`, `links a new follower to the first actor's page`, `keeps an item with a null post without a link`, `drops an unknown type`, `drops an actor link the helper refuses`, `sends before only when given`, `sends up_to_id for mark all`, `clamps the unread count to 0-100`, `forwards the abort signal`.
- [ ] 2. Polling logic and provider (AC1, AC2, AC5). `src/features/notifications/notificationCount.logic.ts` (new, pure): `POLL_INTERVAL_MS = 60_000`, `MAX_BACKOFF_MS = 600_000`, `nextDelay({ outcome: 'ok' | 'rate-limited' | 'error', retryAfterMs, failures })`, `delayOnVisible(lastAnswerAt, now)`, `badgeText(count)` (`''` / `'1'..'99'` / `'99+'`), `bellLabel(count)`, `afterMarkOne(count, wasUnread)` (no change at 100, never below 0), `riseAnnouncement(prev, next)`. `NotificationCountContext.tsx` (new): one timer per tab, `visibilitychange` listener, `AbortController` per request, stops and zeroes on `status !== 'authenticated'`, exposes `{ count, markedOne, markedAll }`; mounted in `src/App.tsx:23-24` beside B2-FE-1's `AccountPreferencesProvider`. Tests `notificationCount.logic.test.ts`: `polls again after 60 s`, `waits Retry-After when it is longer than a minute`, `doubles the wait after each failure up to 10 minutes`, `polls at once on return only after a minute has passed`, `shows no badge for 0, the number to 99 and 99+ for 100`, `names the bell with the count`, `does not decrement from 100`, `announces only a rise`; `NotificationCountContext.test.tsx` (jsdom, `vi.useFakeTimers()`, api mocked): `asks once on sign-in and every minute while visible`, `stops while hidden and resumes after the remaining time`, `aborts and stops on sign-out`, `does not ask for the count after a mark read`, `stops on 401`.
- [ ] 3. Header (AC2, AC3). `src/features/notifications/components/NotificationBell.tsx` (new): a router link to `/notifications` (`FiBell`) wearing the `IconButton` recipe — `IconButton` is a Chakra `Button` with a `forwardRef<HTMLButtonElement>` (`src/design-system/components/actions/IconButton.tsx:15-50`); if its `as` prop does not render a real `a` cleanly, use `ActionLink` with an icon-only label instead (decided in this step, asserted by the test `renders the bell as a link`), name from `bellLabel`, `aria-hidden` badge text, a mounted polite live region for rises; 44 px. `src/app/layouts/Navbar.tsx:344-376`: for a signed-in user render `<NotificationBell display={{ base: 'none', sm: 'inline-flex' }} />` after Write and before `UserMenu`; render `LanguagePriorityMenu` (`:346`) only for guests; menu button (`:272-281`) name and unread dot from the count; mobile menu (`:399-408`) gets a first `NavItem` "Notifications" with the count for signed-in users. `src/app/layouts/UserMenu.tsx:50-112`: a `MenuOptionGroup type="radio" title="Language order"` reusing `LANGUAGE_PRIORITY_OPTIONS` and B2-FE-1's `chooseLanguageOrder`, shown from `sm` (the mobile menu keeps `LanguagePriorityRadios`). Tests `shell.test.tsx`: `shows the bell only to a signed-in reader and only from sm`, `places the bell after Write and before the account menu`, `keeps the language order button in the bar for guests only`, `offers the language order in the account menu`, the existing `hides the language order button below sm and shows it from sm` and `sits first in the right group, before the language order button` updated to the guest case, B-1/B-2 tests (`:166-202`) unchanged; `Navbar.mobile.test.tsx`: `lists Notifications with the count first in the mobile menu for a signed-in reader`, `names the menu button with the unread count`; `NotificationBell.test.tsx` (static markup): `renders the bell as a link`, `renders 99+ for 100 and no badge for 0`, `mounts the live region empty`.
- [ ] 4. Page (AC4, AC5, AC7). `src/features/notifications/useNotificationsPage.ts` (new): first page `limit=20`, `showOlder()` with `before=next_before` (appends, de-duplicates by id), `open(item)` (POST read once, local `read: true`, `markedOne`), `markAll()` (`up_to_id` = newest loaded id, then all loaded read, `markedAll`), error/429 states with `rateLimitWaitMs`-style wait. `components/NotificationList.tsx`, `components/NotificationItem.tsx` (new): sentence per type, up to three `AuthorIdentity` avatars, `<time dateTime>` with relative text (`notifications.format.ts`, `Intl.RelativeTimeFormat('en')`), unread marker with visually hidden "Unread", one link per item (or plain text for `post: null`). `pages/NotificationsPage.tsx` (new) + `src/pages/Notifications.tsx` (thin wrapper); `src/Routes.tsx:38-147` lazy route `/notifications` inside `ProtectedRoute` (no permission). Tests `notifications.format.test.ts`: `writes the sentence for each type with and without others`, `uses "and 1 other"`, `ends with the unavailable-blog phrase for a null post`, `formats relative time`; `useNotificationsPage.test.tsx` (jsdom): `loads the first page`, `appends older items with before`, `marks an unread item read once on open`, `ignores a 404 on mark read`, `marks all up to the newest loaded id`, `keeps items unread when mark all fails`, `shows the wait on 429`; `NotificationsPage.test.tsx` (static markup): `renders loading, empty, error and list states`, `disables Mark all only when nothing loaded is unread and the count is 0`, `mounts the status region`; `src/Routes.test.tsx` > `guards /notifications behind sign-in`.
- [ ] 5. SEO gateway (AC6). `scripts/seo/urls.mjs:68-78`: add `'/notifications'` to `PRIVATE_PATHS` and `pathname === '/notifications/'` to the private check (`:185-195`); there are no sub-routes. Tests `scripts/seo/urls.test.mjs`: `treats /notifications as private and noindex-nofollow`, `treats /notifications/ the same`. Do not run Prettier over `scripts/seo`.
- [ ] 6. Ledger and docs (AC8). Rows for `NotificationBell.tsx` (navigation-primitive), `NotificationList.tsx`, `NotificationItem.tsx` (data-admin-pattern), `NotificationsPage.tsx` (page-composition), `NotificationCountContext.tsx` (behavior-infrastructure), owner `E2-FE-05`; updated rows for `Navbar.tsx`, `UserMenu.tsx`, `LanguagePriorityMenu.tsx`; regenerate `coverage-report.md`; new `design-system/pages/notifications.md`; `docs/agent-guides/project-reference.md` (route `/notifications`, private in the gateway, Source Map); `docs/agent-guides/domain.md` (polling and mark-read rules, header layout table).

## Header layout (signed-in after this ticket; guest unchanged)
Arithmetic, not a measurement: today the signed-in bar is narrower than the guest bar by about 46 px from `sm` up (a 44 px avatar instead of a ~90 px "Sign in", `Navbar.tsx:369-375`, B-1 note `:248-261`). The bell adds 44 px + a 12 px gap (`gap={space[3]}`, `:344`) = 56 px; moving the language-order button out frees the same 56 px (more from `xl`, where it carries a label, `LanguagePriorityMenu.tsx:41-43`). The signed-in bar therefore stays narrower than the guest bar at every width, and the guest bar is the one E1 sized (`navAbout`, `src/theme/tokens/primitives.ts:265-270`). Owner checks each width by eye.

| Width | Guest | Signed in |
|---|---|---|
| 320 | menu, brand icon, theme toggle, Sign in | menu (dot), brand icon, theme toggle, Write (writers), account |
| 681 / 768 | brand, Home, Blog, search, language icon, theme, Write, Sign in | brand, Home, Blog, search, theme, Write, bell, account |
| 831 | + About | + About |
| 1001 | + Contact | + Contact |
| 1169 / 1440 | + language label | as 1001 |

At 320 px a signed-in writer's bar (Write + account) is already wider than the guest's "Sign in" by roughly 30 px; that predates E2 and this ticket adds nothing below `sm`. The owner checks it; a fix, if needed, is a separate shell ticket.

## Files Touched
src/features/notifications/notifications.types.ts (new); src/features/notifications/notifications.api.ts (new); src/features/notifications/notifications.service.ts (new); src/features/notifications/notifications.service.test.ts (new); src/features/notifications/notifications.format.ts (new); src/features/notifications/notifications.format.test.ts (new); src/features/notifications/notificationCount.logic.ts (new); src/features/notifications/notificationCount.logic.test.ts (new); src/features/notifications/NotificationCountContext.tsx (new); src/features/notifications/NotificationCountContext.test.tsx (new); src/features/notifications/useNotificationsPage.ts (new); src/features/notifications/useNotificationsPage.test.tsx (new); src/features/notifications/components/NotificationBell.tsx (new); src/features/notifications/components/NotificationBell.test.tsx (new); src/features/notifications/components/NotificationList.tsx (new); src/features/notifications/components/NotificationItem.tsx (new); src/features/notifications/pages/NotificationsPage.tsx (new); src/features/notifications/pages/NotificationsPage.test.tsx (new); src/pages/Notifications.tsx (new); src/Routes.tsx; src/Routes.test.tsx; src/App.tsx; src/app/layouts/Navbar.tsx; src/app/layouts/UserMenu.tsx; src/app/layouts/shell.test.tsx; src/app/layouts/Navbar.mobile.test.tsx; scripts/seo/urls.mjs; scripts/seo/urls.test.mjs; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/notifications.md (new); docs/agent-guides/project-reference.md; docs/agent-guides/domain.md

## Patterns to Follow
- Abortable requests and 429 wait: `src/features/search/useSiteSearch.ts`, `src/features/search/search.logic.ts:26-33`, `src/core/services/api.service.ts:118-143`.
- Header controls by width and the mobile menu: `src/app/layouts/Navbar.tsx:343-411`; account menu items: `src/app/layouts/UserMenu.tsx:50-112`; radio group in a Chakra menu: `src/app/layouts/LanguagePriorityMenu.tsx:45-66`.
- Cursor "Load more": `src/features/comments/useBlogComments.ts:316`, `src/features/comments/components/CommentSection.tsx:203`.
- Private route and gateway list: `src/Routes.tsx:116-131`, `scripts/seo/urls.mjs:68-78,185-195`.
- jsdom with fake timers: `src/features/search/useSiteSearch.test.tsx`.

## Risks
- **Per-user count bucket** (10 + 1/10 s, E2-BE-03 D12): several visible tabs each poll once a minute; ten visible tabs plus reloads can hit 429, which only delays the badge. No count request follows mark-read.
- **Language order leaves the bar for signed-in readers** (visible change, Open Question). If the owner rejects it, the alternative is to keep it and verify 681-1168 px by eye; at those widths the signed-in bar would be about 10 px wider than the guest bar.
- **Shell imports a feature** (`Navbar.tsx` -> `NotificationBell`), as E1-FE-07 accepted (`Navbar.tsx:43-44`).
- **Older backend:** 404 on the count is treated as an error (silent backoff); the release order prevents it.
- Shared files with other E2 FE tickets and merge order:
  - `Navbar.tsx`, `shell.test.tsx`, `Navbar.mobile.test.tsx`, `LanguagePriorityMenu.tsx`, `LanguagePriorityRadios.tsx` — E2-FE-01 (theme and language choices through `AccountPreferencesContext`). B2-FE-1 merged in wave 1; this bundle rebases on it.
  - `App.tsx` — E2-FE-01 (`AccountPreferencesProvider`, `OnboardingGate`).
  - `UserMenu.tsx`, `Routes.tsx`, `Routes.test.tsx` — this ticket only in E2.
  - `scripts/seo/urls.test.mjs` — E2-FE-06 adds a `feed` canonical test. Wave 2 order: B2-FE-3 first, then B2-FE-4.
  - E2-FE-06 does not touch `Navbar.tsx`.
  - Ledger, coverage report, `domain.md`, `project-reference.md` — every bundle.

## Verification
`yarn test src/features/notifications src/app/layouts src/Routes.test.tsx` ; `yarn test scripts/seo` ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E2-BE-03 and E2-BE-04: follow an author who then publishes, comment on your own and another post, reply, follow back (each type appears, grouped); badge updates within a minute; hide the tab for two minutes (network panel: no requests while hidden, one on return); open an item (marked, badge -1); Mark all; more than 20 items (Show older); unpublish a post (its item disappears after reload); 100+ unread ("99+"); sign out (polling stops); header at 320, 681, 768, 831, 1001, 1169, 1440 px for guest, signed-in reader and signed-in writer, light and dark; reduced motion; keyboard; VoiceOver hears the bell name and one announcement when the count rises; after `yarn build` + `yarn preview:meta`, the HTML of `/notifications` carries the gateway's `noindex, nofollow` robots meta.

## ADR
- Decision: a bell link to a full page, a per-tab poller that only runs when visible, local count updates after mark-read, and the language-order button moving into the account menu for signed-in readers so the bell fits.
- Drivers: the per-user rate limit; header crowding at 681-1168 px; accessibility of a simple link over a popover list.
- Alternatives: a popover preview under the bell (more focus management, extra list request per open); hiding another nav link (binding prefers menus); keeping language order and gambling on 10 px.
- Why chosen: fits by construction, fewest requests, simplest semantics.
- Consequences: signed-in readers change language order from the account menu (or the mobile menu below `sm`).
- Follow-ups: browser push (Đợt 4), a dropdown preview if usage asks for it.

## Open Questions
- Move the language-order control into the account menu for signed-in readers from `sm` (visible nav change). Recommendation: yes; it pays exactly for the bell and the language order is now an account setting.
- Bell as a link to `/notifications` rather than a dropdown. Recommendation: link.
- Unread dot on the mobile menu button and a "Notifications" link at the top of the mobile menu (visible change below `sm`). Recommendation: yes.
- Grouping by UTC day is E2-BE-03 OQ1; a reader in Vietnam sees "today" split at 07:00 local. Recommendation: accept for E2.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on every open question; these override anything above that conflicts.
- Schema S2 exactly as approved (migrations 000025, 000026, 000027); no other schema change in E2.
- Every open question in this plan takes the recommendation written in it.
- Signed-in readers: the language-order control moves into the account menu; guests keep it in the header. The bell shows from 681 px; below that the mobile-menu button carries an unread dot and the menu lists Notifications.
- The Follow button is allowed in the post header next to the author (the reader opening-metadata rule is relaxed for this one author action) and also appears in the end-of-post author block.
- Accepted gaps: a reader who followed after the first publish, or anyone after the 90-day purge, can be notified again on republish; feeds order by created_at like E1.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

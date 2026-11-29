# Spec: E1-FE-01 — Admin screen to manage topics

## Metadata
- Epic / Bundle: E1 / B1-FE-1 `admin-topics` (wave 2)
- Type: brownfield
- Base: `epic-horizon-e1` (E0 merged, including B0-FE-4 `home-trending`)
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E1-BE-03 (`worktrees/e1-be/.omc/specs/deep-interview-e1-be-03-admin-topics.md`, "API Contract")

## Goal
An administrator manages the topic list from `/admin/topics`, next to `/admin/access`: sees every topic, hidden ones included, with its published post count; adds a topic; edits its name and description; hides and unhides it. The slug (the topic's address) is shown read-only and can only be chosen once, at creation.

## Decisions
- New protected route `/admin/topics`, guarded by `taxonomy:manage` (the permission E1-BE-03 checks; its D1 cites the backend's `services/authorization_service.go:27`), not `roles:assign` like `/admin/access` (`src/Routes.tsx:129-136`). `taxonomy:manage` is already a known permission in the app (`src/core/authorization/authorization.ts:11`).
- The account menu gains "Topics" for users who hold `taxonomy:manage`, beside "Access management" (`src/app/layouts/UserMenu.tsx:74-86`).
- Feature module mirrors access management (`src/features/access-management/*`): `api -> service -> hook -> page`. The list is the server's, in the server's order (name, case-insensitive). The page never shows a change as applied before the response that says so; rows are replaced with `response.data` (same rule as `useAccessManagement.ts:54-70`).
- One page, three areas: header, an "Add a topic" form, and the topic table (`DataTable`, which stacks into labelled cards on a phone, `src/design-system/patterns/data/DataTable.tsx:14-20`). Editing opens an edit panel above the table for one topic at a time; the slug is shown there as text, never as an input.
- Slug on create: optional field. Empty means the backend derives it from the name (E1-BE-03 D3). The app does not port the derivation; it validates only the format (`^[a-z0-9]+(-[a-z0-9]+)*$`, 1-64) so an obviously invalid value never leaves the browser. When the backend answers that it cannot derive a slug, the form keeps the input and asks for one under the slug field.
- Client validation mirrors the contract limits (name trimmed 1-64, description trimmed 1-2000) so errors show before a request; the server stays the authority and its 400 detail is shown when the client did not catch it.
- Hide asks for confirmation through `DestructiveAction` with `isReversible`, because it removes the topic from rows, filters, the sitemap and classification. Unhide is one click, no confirmation.
- Editing a name or description affects only future classification (E1-BE-03 D7); the screen says so once, in the edit panel.
- The SEO gateway treats every `/admin/` path as private (`noindex-nofollow`, the app shell) instead of listing `/admin/access` alone (`scripts/seo/urls.mjs:46-57`); without it a refresh on `/admin/topics` would be served as a 404 page.
- No delete control anywhere (E1-BE-03 D2).

## Constraints
- Built against E1-BE-03 only: `GET /admin/topics`, `POST /admin/topics`, `PATCH /admin/topics/{id}`; error body `{"error": "..."}` reaches `ApiError.message` (`src/core/services/api.service.ts:169-184`). No other endpoint, field or backend change.
- Release: B1-FE-1 may reach production only after B1-BE-1 and B1-BE-2 (E1-BE-01, E1-BE-03) are deployed; before that every call is a 404 and the page would show its error state.
- Design system v2 primitives and patterns only (`DataTable`, `DestructiveAction`, `Field`, `Input`, `Textarea`, `StatusBadge`, `PermissionState`, `ErrorState`, `EmptyState`, `PageLoading`); no new design-system component. New feature files get rows in `design-system/component-inventory.md` so `yarn coverage:design-system` stays clean.
- Interface copy in English.

## Non-Goals
- Reassigning a post's topic, re-running classification, deleting topics (not in any E1 contract).
- Editing a slug after creation.
- Public topic pages, topic rows, filters (E1-FE-02/03/05).
- Audit history of topic edits (E1-BE-03 D9).

## States
| State | What the admin sees |
|---|---|
| Signed out | Redirect to `/login`, returning to `/admin/topics` (`src/components/ProtectedRoute.tsx:27-30`) |
| Signed in without `taxonomy:manage` | The existing "This workspace is not available to your account" panel (`ProtectedRoute.tsx:32-61`); the menu item is absent |
| Permission revoked mid-session (403 from the API) | `PermissionState` replacing the page body |
| Loading list | `PageLoading` |
| List failed (network, 5xx, 401 after refresh) | `ErrorState` with retry |
| Empty list | `EmptyState` above an open "Add a topic" form |
| Ready | Form + table; hidden topics show a "Hidden" badge; post count 0 shows "0" |
| Saving (create, edit, hide, unhide) | The submitting control shows its busy state; other row actions stay usable |
| Validation error (client or 400) | Field-level error under the offending field; values kept |
| Conflict (409) | Error under the name field (or slug field on create) |
| Topic gone (404 on PATCH) | Panel error with a "Reload topics" action |

## Proposed Copy
- Menu item: "Topics"
- Eyebrow: "Administration"; heading: "Topics"
- Intro: "Topics group blogs by subject. Each published blog is given one topic automatically, using the descriptions below. Hidden topics leave the topic rows, filters and sitemap, but their pages and blogs stay online."
- Form heading: "Add a topic"
- Field "Name" (hint: "Up to 64 characters.")
- Field "Address" (hint: "Optional. Lowercase letters, digits and hyphens. Leave it empty to make one from the name. The address can't be changed later.") with the prefix shown as text: "/topics/"
- Field "Description" (hint: "Used to decide which blogs belong here. Up to 2,000 characters.")
- Button: "Add topic"; busy: "Adding..."
- Success notice: "Topic added."
- Table caption: "All topics"; columns: "Topic", "Address", "Blogs", "Status", "Actions"
- Status badges: "Visible", "Hidden"
- Row actions: "Edit", "Hide", "Show"
- Accessible names: "Edit {name}", "Hide {name}", "Show {name}"
- Edit panel heading: "Edit {name}"; read-only line: "Address: /topics/{slug} (can't be changed)"; note: "Changes apply to blogs published from now on. Blogs keep the topic they already have."; buttons: "Save changes" / "Saving...", "Cancel"
- Success notices: "Topic updated.", "{name} is hidden.", "{name} is visible again."
- Hide confirmation (`DestructiveAction`): action "Hide {name}"; subject "{name} has {n} published blog(s)"; consequence "It leaves the topic rows, the /blog filter and the sitemap, and new blogs are no longer given this topic. Its page and its blogs stay online. You can show it again at any time."
- Errors:
  - "Enter a name." / "Use 64 characters or fewer."
  - "Enter a description." / "Use 2,000 characters or fewer."
  - "Use lowercase letters, digits and single hyphens, like data-engineering."
  - "This name has no letters or digits to make an address from. Enter an address." (400 "slug cannot be derived")
  - "A topic with this name or address already exists." (409)
  - "This topic no longer exists." + action "Reload topics" (404)
  - "Your account can no longer manage topics." (403)
  - List failure: failedAction "load the topics"; save failure fallback: "The change could not be saved. Try again."
- Empty state: subject "topics"; next action "Add the first topic below."

## Accessibility and Responsive
- Every field has a visible label and its hint and error linked through `Field` (`aria-describedby`, `aria-invalid`).
- After create, focus moves to the success notice; after a failed submit, to the first invalid field; opening Edit moves focus to the panel heading; Save or Cancel returns focus to that row's Edit button; closing the hide confirmation returns focus to the Hide button.
- Row action buttons carry the topic name in their accessible name.
- `DataTable` keeps `role="table"` semantics in the stacked phone layout (`DataTable.tsx:14-20`); the page never scrolls sideways at 320 px.
- A human checks by eye: 320, 768, 1024 and 1440 px in light and dark; keyboard-only add, edit, hide and show; reduced motion (no motion is added by this page beyond existing primitives).

## Acceptance Criteria
- [ ] AC1 — `/admin/topics` renders the topic screen for a user with `taxonomy:manage`; a user without it gets the existing not-available panel; a signed-out visitor is sent to `/login`; the account menu lists "Topics" only for `taxonomy:manage`.
- [ ] AC2 — The table lists every topic from `GET /admin/topics` in the server's order, hidden ones included, with address `/topics/{slug}`, post count and a Visible/Hidden badge.
- [ ] AC3 — Adding a topic sends `POST /admin/topics` with trimmed name and description, and the slug only when filled; the new row comes from the response; client validation blocks blank or over-long fields and a malformed slug without a request.
- [ ] AC4 — Editing sends `PATCH /admin/topics/{id}` with only the changed `name`/`description`, never `slug`, and sends nothing when nothing changed; the slug is shown read-only; the row is replaced from the response.
- [ ] AC5 — Hide requires confirmation and sends `{"hidden": true}`; Show sends `{"hidden": false}` without confirmation; the badge changes only after the response.
- [ ] AC6 — 400, 403, 404 and 409 responses each show the mapped copy in the right place; a 403 on the list shows `PermissionState`; any other list failure shows `ErrorState` with a working retry.
- [ ] AC7 — The SEO gateway classifies `/admin/topics` (and every `/admin/` path) as private.
- [ ] AC8 — Works at 320-1440 px, light and dark, keyboard only (owner check by eye).
- [ ] AC9 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

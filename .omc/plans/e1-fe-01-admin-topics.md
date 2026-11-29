# Plan: E1-FE-01 — Admin screen to manage topics

Spec: `.omc/specs/deep-interview-e1-fe-01-admin-topics.md`. Bundle B1-FE-1 `admin-topics` (wave 2), one ticket. Contract: E1-BE-03 API Contract.

## Requirements Summary
- `/admin/topics`, guarded by `taxonomy:manage`, lists every topic (hidden included) with its published post count, adds a topic, edits name and description, hides and unhides. Slug shown read-only; settable only on create (optional, backend derives it when empty).
- Account menu entry "Topics" for `taxonomy:manage`.
- Gateway classifies every `/admin/` path as private.
- No backend change; only `GET/POST /admin/topics` and `PATCH /admin/topics/{id}`.

## Acceptance Criteria
1. AC1 — Route, guard and menu entry (taxonomy:manage only; not-available panel otherwise; signed-out redirect).
2. AC2 — Table of every topic in server order with address, count, Visible/Hidden.
3. AC3 — Create with trimmed fields, slug only when filled; client validation blocks bad input without a request; row from the response.
4. AC4 — Edit sends only changed name/description, never slug; row from the response.
5. AC5 — Hide with confirmation, Show without; badge changes only after the response.
6. AC6 — 400/403/404/409 mapped copy; list 403 -> PermissionState; other list failure -> ErrorState + retry.
7. AC7 — Gateway: `/admin/topics` private.
8. AC8 — 320-1440 px, light/dark, keyboard (owner by eye).
9. AC9 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [x] 1. Types, API and service (AC2-AC6). New `src/features/topics-admin/topics-admin.types.ts` (`AdminTopic` = contract `AdminTopicData`; `AdminTopicList { data }`; `AdminTopicMutation { data; message }`; `CreateTopicInput { name; description; slug? }`; `UpdateTopicInput { name?; description?; hidden? }`), `topics-admin.api.ts` (`listTopics()` -> `apiService.get('/admin/topics')`; `createTopic(input)` -> `post('/admin/topics', body)` omitting `slug` when empty; `updateTopic(id, patch)` -> `patch('/admin/topics/${id}', patch)`), `topics-admin.service.ts` with a lazy singleton, as `src/features/access-management/access-management.api.ts:5-13` and `access-management.service.ts:5-22`. Pure validation in `topics-admin.logic.ts`: `validateTopicDraft({ name, description, slug })` -> field errors (trim, 1-64, 1-2000, slug regex and length), `changedFields(original, draft)` -> minimal PATCH body (never `slug`), or `null` when nothing changed (the backend answers 400 to an empty body, so "Save changes" stays disabled and no request is sent), `topicAdminErrorCopy(error)` -> `{ field?: 'name'|'slug'|'description'|'form', message }` mapping 400 details from the contract (`name is required`, `... at most 2000 characters`, `slug must match ...`, `slug cannot be derived from name; send a slug`, unknown detail -> server text), 403, 404, 409 (copy in the spec). Tests `topics-admin.logic.test.ts`: `trims and accepts a valid draft`, `rejects blank and over-long name and description`, `rejects a slug with uppercase, spaces, double hyphens or 65 characters`, `accepts an empty slug`, `sends only the changed fields and never the slug`, `returns null when nothing changed (trimmed values compared)`, `maps each contract error to its copy and field`, `falls back to the server text for an unknown 400`. `topics-admin.service.test.ts`: `lists from /admin/topics`, `creates without slug when it is empty`, `creates with a slug when one is given`, `patches only the given fields` (api mocked, as `access-management.service.test.ts`).
- [x] 2. Hook (AC2-AC6). `src/features/topics-admin/useTopicAdmin.ts` modelled on `useAccessManagement.ts:17-98`: `topics`, `loading`, `listError`, `listDenied` (403), `reload`, `createTopic(draft): Promise<boolean>`, `updateTopic(id, patch): Promise<boolean>`, `setHidden(id, hidden): Promise<boolean>`, `pendingId`, `notice`, `mutationError` (`{ topicId|'create', field, message }`). Rows are replaced only from `response.data`; a created topic is inserted, then the list is re-sorted by `name` case-insensitively then `id` (the server order, E1-BE-03 GET), so no reload is needed. Tests `useTopicAdmin.test.tsx` with the service mocked, in the jsdom harness hooks already use (`// @vitest-environment jsdom`, `createRoot`, `act`; `worktrees/b0-fe-4/src/features/home/useMostReadPosts.test.tsx:1-14`): `replaces a row only from the server response`, `keeps the list unchanged when a save fails`, `inserts a created topic in name order`, `flags listDenied on a 403`.
- [x] 3. Page (AC1-AC6, AC8). `src/features/topics-admin/pages/TopicAdminPage.tsx` composing `ContentContainer`/`Section`/`Stack`, `Eyebrow`, `Heading recipe="pageTitle"`, `Text` (header as `AccessManagementPage.tsx:150-163`); `src/features/topics-admin/components/TopicForm.tsx` (mode `create` | `edit`; `Field` + `Input`/`Textarea`; slug input only in create, a read-only line in edit); `components/TopicTable.tsx` (`DataTable` with columns Topic, Address, Blogs (`isNumeric`), Status (`StatusBadge`), Actions (two `Button tone="secondary" size="sm"` with accessible names)); hide confirmation with `DestructiveAction isReversible` exactly as `AccessManagementPage.tsx:177-188`. Loading, 403, error and empty branches as `AccessManagementPage.tsx:107-128,167-169`. Focus management: refs on the edit panel heading, the row buttons and the notice. Tests `pages/TopicAdminPage.test.tsx` (static markup, hook mocked via `vi.mock`, same harness as `src/features/access-management/pages/AccessManagementPage.test.tsx:1-40`): `shows the loading surface`, `shows PermissionState on a 403`, `shows an error with a retry on any other failure`, `shows the empty state above the add form`, `lists hidden and visible topics with address, count and badge`, `shows the slug as text in the edit panel and no slug input`, `names each row action after its topic`, `shows a conflict under the name field`, `renders no delete control`. `components/TopicForm.test.tsx`: `marks an invalid field and links its error`, `keeps the typed values after a failed submit`.
- [x] 4. Route, menu and guard (AC1). `src/pages/TopicAdmin.tsx` thin wrapper (as `src/pages/Tag.tsx:1`); `src/Routes.tsx`: lazy import and `<Route path="/admin/topics" element={<ProtectedRoute requiredPermission="taxonomy:manage"><TopicAdmin /></ProtectedRoute>} />` after `/admin/access` (`Routes.tsx:129-136`). `src/app/layouts/UserMenu.tsx`: `canManageTopics = can(user.authorization, 'taxonomy:manage')` and a "Topics" `MenuItem` styled as `UserMenu.tsx:74-86`, placed before "Access management". Tests: `src/Routes.test.tsx` permission matrix (`:64-95`) gains `['/admin/topics', AUTHOR]` denied and `['/admin/topics', ADMIN_WITH_TAXONOMY]` allowed (the existing `ADMIN` list at `:42` lacks `taxonomy:manage`; add it, matching the backend admin role); `src/app/layouts/shell.test.tsx` > `lists Topics in the account menu only for taxonomy:manage`.
- [x] 5. Gateway private paths (AC7). `scripts/seo/urls.mjs:147-156`: add `pathname === '/admin' || pathname.startsWith('/admin/')` to the private branch and drop the single `'/admin/access'` entry from `PRIVATE_PATHS` (`:56`). Test in `scripts/seo/urls.test.mjs` > `marks private routes noindex and unknown or invalid routes missing` (`:328`): add `/admin/topics` and `/admin/anything` as `private`. Do not run Prettier on `scripts/seo`.
- [x] 6. Ledger and docs (AC9). `design-system/component-inventory.md`: rows for `src/features/topics-admin/pages/TopicAdminPage.tsx`, `components/TopicForm.tsx`, `components/TopicTable.tsx`, `src/pages/TopicAdmin.tsx` (category `data-admin-pattern` / `page-composition`, disposition `migrated`, owner `E1-FE-01`), and update the counts block; regenerate `design-system/coverage-report.md` with `yarn coverage:design-system`. `docs/agent-guides/project-reference.md` Routes (`:42-66`): add `/admin/access` (missing today) and `/admin/topics` with their permissions. `docs/agent-guides/domain.md` Observed Endpoints (`:47-56`): `GET/POST /admin/topics`, `PATCH /admin/topics/:id`.

## Files Touched
src/features/topics-admin/topics-admin.types.ts (new); src/features/topics-admin/topics-admin.api.ts (new); src/features/topics-admin/topics-admin.service.ts (new); src/features/topics-admin/topics-admin.service.test.ts (new); src/features/topics-admin/topics-admin.logic.ts (new); src/features/topics-admin/topics-admin.logic.test.ts (new); src/features/topics-admin/useTopicAdmin.ts (new); src/features/topics-admin/useTopicAdmin.test.tsx (new); src/features/topics-admin/pages/TopicAdminPage.tsx (new); src/features/topics-admin/pages/TopicAdminPage.test.tsx (new); src/features/topics-admin/components/TopicForm.tsx (new); src/features/topics-admin/components/TopicForm.test.tsx (new); src/features/topics-admin/components/TopicTable.tsx (new); src/pages/TopicAdmin.tsx (new); src/Routes.tsx; src/Routes.test.tsx; src/app/layouts/UserMenu.tsx; src/app/layouts/shell.test.tsx; scripts/seo/urls.mjs; scripts/seo/urls.test.mjs; design-system/component-inventory.md; design-system/coverage-report.md (generated); docs/agent-guides/project-reference.md; docs/agent-guides/domain.md

## Patterns to Follow
- Admin feature layering and server-truth state: `src/features/access-management/useAccessManagement.ts:7-98`, page `pages/AccessManagementPage.tsx:59-193`.
- Confirmed, reversible change: `DestructiveAction` usage `AccessManagementPage.tsx:177-188`.
- Error text from the backend: `ApiError` message from `{"error"}` (`src/core/services/api.service.ts:169-184`).
- Permission-gated menu item: `src/app/layouts/UserMenu.tsx:29-30,74-86`.
- Static-markup page tests with a mocked hook: `AccessManagementPage.test.tsx:1-40`.

## Risks
- `taxonomy:manage` vs `roles:assign`: today both belong only to `admin` in the backend, but the app must not assume that; the matrix test pins the right permission.
- Server-side name uniqueness is case-insensitive only in the service (E1-BE-03 Open Question 1); two admins racing could create `AI` and `ai`. Visible in the table; no client mitigation.
- Slug derivation is not ported: the admin learns the derived slug only after creating. The hint says the address cannot change; a mistake means hiding the topic and creating another (owner accepted no delete).
- `DataTable` with a 5-column definition stacks on phones (`DataTable.tsx:14-20`); the action buttons must keep 44 px targets in the stacked card. Owner checks at 320 px.
- Shared files with other E1 FE tickets and merge order:
  - `src/Routes.tsx` and `src/Routes.test.tsx` — E1-FE-02 adds `/topics/:topic`. Adjacent lines in the route list.
  - `scripts/seo/urls.mjs` and `urls.test.mjs` — E1-FE-02 (topic kind after the tag block `:243-275`), E1-FE-06 (feed `lang`), E1-FE-05 (test only). This ticket edits only the private branch.
  - `design-system/component-inventory.md`, `design-system/coverage-report.md`, `docs/agent-guides/project-reference.md` — every E1 FE bundle adds rows.
  - Order: B1-FE-1 and B1-FE-2 are both wave 2; merge B1-FE-1 first (smallest diff), B1-FE-2 rebases. Regenerate `coverage-report.md` after each merge instead of resolving it by hand.

## Verification
`yarn test src/features/topics-admin src/Routes.test.tsx src/app/layouts` ; `yarn test scripts/seo` ; `yarn test` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo` (its style differs from `src`; `yarn format` only covers `src/**`). Owner, on the dev server against a backend with E1-BE-03: as admin add a topic with and without an address, edit, hide (confirm), show; as an author open `/admin/topics`; at 320, 768, 1024, 1440 px in light and dark; keyboard only, checking focus after each action (AC8).

## ADR
- Decision: a separate `taxonomy:manage` route and feature module, modelled on access management, with the slug create-only and not derived in the browser.
- Drivers: the backend guards topics with `taxonomy:manage`; one source of truth for slug derivation; server-truth UI already proven on `/admin/access`.
- Alternatives: a tab inside `/admin/access` (different permission, different page purpose); porting the backend slug derivation for a live preview (two implementations to keep equal, Vietnamese edge cases).
- Why chosen: least code, no duplicated rules, consistent admin pattern.
- Consequences: the derived slug is visible only after creation; the gateway now treats all of `/admin/` as private.
- Follow-ups: if more admin screens arrive, an "Administration" index page linking them.

## Open Questions
- None that block. (Name uniqueness ignoring case is E1-BE-03 Open Question 1; the screen needs no change either way.)


## Owner-Side Decisions on Open Questions (2026-11-29)
Recorded by the orchestrator. The owner approved this plan and asked for the recommended option on each open question; these override anything above that conflicts.
- Schema S1 as approved: no schema change beyond migrations 000023 and 000024.
- The ten seed topics are final: Engineering, AI, Product, Design, Career, Teamwork, Startup, Productivity, Learning, Life; slug is the lowercase name. Descriptions can be edited later in the admin screen.
- Language is detected by the AI in the publish-time job.
- Topics are hidden, never deleted; slugs never change.
- Every other open question takes the recommendation written in this plan.
- Any command or reindex that touches production data runs only with the owner's separate approval.

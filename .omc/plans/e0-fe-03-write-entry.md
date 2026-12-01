# Plan: E0-FE-03 — "Write" for everyone and the `/write` page

## Requirements Summary
- Navbar "Write" visible to every visitor (desktop bar + mobile menu); signed in with write permission → `/blog-editor` (with the existing "Publish" swap on the editor), otherwise → `/write`.
- New public route `/write`: three sections in order (writing + series, analytics, Writer MCP) plus one AI-training request line; CTA depends on auth state.
- Sign-up / sign-in started from `/write` ends in `/blog-editor`, including Google SSO and the email-verification detour.
- SEO gateway: title, description, canonical, sitemap entry for `/write`. Built only from DS primitives + Dawn motion; English UI.
- Ships together with E0-BE-01 (new accounts must not hit a "not available" panel).

## Acceptance Criteria
1. AC1 — Signed out, "Write" is in the desktop navbar and the mobile menu and leads to `/write`.
2. AC2 — Signed in with write permission, "Write" leads to `/blog-editor`; the editor-page "Publish" behaviour is unchanged.
3. AC3 — `/write` renders the three sections in the decided order plus the AI-training line, with the correct primary action for signed-out and signed-in visitors.
4. AC4 — From `/write`, completing sign-up or sign-in lands in the editor.
5. AC5 — The SEO gateway serves title, description and canonical for `/write`, and the sitemap lists it.
6. AC6 — Works at 320, 390, 768, 1024 and 1440 px, light and dark, normal and reduced motion.
7. AC7 — The owner has reviewed copy and layout in the preview.
8. AC8 — `yarn test`, `yarn lint`, `yarn format`, `yarn build` pass (plus `yarn test scripts/seo`).

## Proposed Copy
Owner reviews this wording before implementation (AC7). Uses "blog"/"writing", not "post" (design-system rule).
- Eyebrow: `Write on Horizon`
- Headline (h1, `Typeset`, emphasis on "long run."): **A quiet place to write for the long run.**
- Lede: `Horizon is built for people who write to think. Draft in a calm editor, publish when it is ready, and see who actually reads it.`
- Section 1 heading (h2): **Write without the clutter**
  `A distraction-free editor with Markdown, code blocks and diagrams. Group related blogs into a series so readers can follow a longer piece from the first part to the last.`
- Section 2 heading (h2): **Know who reads you**
  `Analytics show views for each blog, how far readers get, and where they came from, so you can see what landed without guessing.` (grounded in `AnalyticsTrafficSourceMetric`, `author-analytics.types.ts:101`, and the completion metrics)
- Section 3 heading (h2): **Write with your own AI agent**
  `Connect an AI agent you already use through the Horizon Writer MCP. It can draft and edit blogs on your account; you decide what gets published.`
- AI-training line (`Text recipe="metadata"`): `Horizon asks AI training crawlers not to collect your blogs. This is a request crawlers can choose to respect, not a technical block.` (blocked on Open Question 1)
- Signed out: primary `Create an account` → `/register`; secondary `Sign in` → `/login`.
- Signed in: primary `Start writing` → `/blog-editor`.
- SEO title: `Write on Horizon`; description: `Write long-form blogs and series on Horizon, see who reads them, and draft with your own AI agent.`

## Implementation Steps
- [x] 1. Navbar destination logic (AC1, AC2). `src/app/layouts/navbar.logic.ts`: add pure `writeEntryPath(input: { signedIn: boolean; canWrite: boolean }): '/blog-editor' | '/write'` (`/blog-editor` only when signed in AND canWrite). Test: `src/app/layouts/shell.test.tsx` → `describe('writeEntryPath')` `it('sends writers to the editor and everyone else to /write')`.
- [x] 2. Navbar render (AC1, AC2). `src/app/layouts/Navbar.tsx:318-326`: replace the `user && canWrite && !isEditorPage` branch with `!isEditorPage` → `<NavItem to={writeEntryPath(...)}>Write</NavItem>`; signed-out instance gets `display={{ base: 'none', sm: 'inline-flex' }}` so the 320px "Sign in" fit (B-1, `:226-241`) is untouched. Keep the `Publish` branch (`:322-326`) byte-identical. Mobile menu (`:355-361`): append a `NavItem` "Write" with the same path after `SITE_LINKS`, `onClick={onClose}`. Tests in `shell.test.tsx` `describe('the site header (Navbar)')`:
  - `it('offers Write to a signed-out reader, leading to /write')` (asserts `href="/write">Write`, and "Sign in" still present).
  - Update `it.each(... 'offers the actions the backend grants')` (`:228-255`): `write` row now asserts `href="/blog-editor">Write` for granted, `href="/write">Write` otherwise (decision in ADR-2).
  - `it('keeps Publish on the editor page for writers')` (render with `MemoryRouter initialEntries={['/blog-editor']}`; asserts `Publish` button, no Write link).
  - `src/app/layouts/Navbar.mobile.test.tsx` → `it('lists Write in the mobile menu, leading to /write')` (open menu via trigger click, query `#site-navigation-mobile a[href="/write"]`).
- [x] 3. `/write` page (AC3, AC6). Create `src/features/write/pages/WritePage.tsx`, `src/features/write/write.copy.ts` (exported constants for every string in Proposed Copy, so tests and owner review read one file), thin `src/pages/Write.tsx` (`export { default } from '../features/write/pages/WritePage'`), and `<Route path="/write" element={<Write />} />` in `src/Routes.tsx` after `/about` (`:53`), lazy like `:8-9`. Composition (Contact/About shell, no new visual system):
  - Hero: `ContentContainer` + `Section density="comfortable" aria-labelledby="write-title"`, `Eyebrow`, `Heading recipe="display" as="h1"` with `Typeset emphasis`, `Text recipe="prose"` lede, CTA row of `ActionLink weight="primary"` + `ActionLink` secondary (state `{ from: '/blog-editor' }`, step 4).
  - Three sections: `Section density="compact"`, each a `Stack` with `Heading recipe="sectionTitle" as="h2"` + `Text recipe="body" maxW="prose"`, inside one `SignalRoute pace="position"` with `SignalLine tone="action"` and a `SignalTarget` per section heading (About pattern) and `Reveal` per block; icons from `react-icons/fi` (`FiFeather`, `FiBarChart2`, `FiCpu`) in `action.*` color.
  - AI line: `Text recipe="metadata"` under a `Divider`, last item in the page.
  - CTA chosen from `useAuth().user`. Signed in → `Start writing` → `/blog-editor`.
  - Test `src/features/write/pages/WritePage.test.tsx` (`renderToStaticMarkup` pattern of `ContactPage.test.tsx`, `vi.mock` AuthContext):
    - `it('renders the three sections in order, then the AI-training line')` (indexOf ordering of the three h2 strings and the line).
    - `it('offers Create an account and Sign in to a signed-out visitor')` (`href="/register"`, `href="/login"`).
    - `it('offers Start writing to a signed-in visitor')` (`href="/blog-editor"`, no `/register`).
    - `it('has exactly one h1')`.
- [x] 4. Return destination (AC4). CTA links pass `state={{ from: '/blog-editor' }}`; existing plumbing already carries it: Login `:96,:133`, Register `:51,:156`, Google SSO `buildGoogleSsoStartUrl(redirectTo)` (`LoginPage.tsx:186`, `RegisterPage.tsx:193`), callback `LoginCallbackPage.tsx:65`, verify detour same-tab `RegisterPage.tsx:139-145` → `VerifyEmailPage.tsx:101`. Gap: the emailed verification link opens a fresh document with no router state (`VerifyEmailPage.tsx:69-72` re-navigates with `locationState ?? undefined`), so "Sign in" goes to `/`. Fix (ADR-1): `src/features/auth/utils/returnDestination.ts` with `rememberReturnDestination(path)`, `readReturnDestination()`, `clearReturnDestination()` (localStorage key `horizon.auth.returnTo`, value passed through `normalizeRedirectTo`, try/catch around storage). Register calls remember on the pending branch (`:130`); VerifyEmailPage uses `locationState?.from ?? readReturnDestination()` for `signInState` (`:101`); Login clears after success (`:133`). Tests:
  - `src/features/auth/utils/returnDestination.test.ts` → `it('stores only same-origin paths')`, `it('returns null when storage throws')`.
  - `src/features/auth/pages/VerifyEmailPage.test.tsx` → `it('points Sign in at the remembered editor destination after an emailed link')`.
  - `src/features/auth/utils/googleSso.test.ts` → `it('keeps /blog-editor as the SSO redirect_to')`.
- [x] 5. SEO gateway (AC5). Four places, all keyed `write`: `scripts/seo/urls.mjs:29` add `'/write'` to `STATIC_PATHS`; `scripts/seo/server.mjs:88` add `STATIC_METADATA.write` (title/description from Proposed Copy); `scripts/seo/render.mjs:167` add `STATIC_PAGES.write` (h1 + one sentence + links to `/register`, `/blog`); `scripts/seo/feeds.mjs:55-60` add `/write` to the sitemap list. Tests:
  - `urls.test.mjs` → `it('classifies /write as an indexable static page')` (canonicalPath `/write`, `?ref=` → noindex-follow).
  - `render.test.mjs` → extend `renders static, private, and error fallback documents` with `renderStaticPage('write')` containing `Write on Horizon` (guards the About fallback at `render.mjs:189`).
  - `feeds.test.mjs:58` add `'/write'` to the path loop.
  - `server.test.mjs` → `it('serves /write with its own title, description and canonical')`.
- [x] 6. Docs (AC3, AC6). `design-system/pages/write.md` (unique content hierarchy and primary-action pattern, per `design-system/pages/README.md:37-45`; required sections per `:47`), list it under Public in `design-system/pages/README.md:17`; `docs/agent-guides/design-system.md` read-order list; `docs/agent-guides/project-reference.md` Routes (`/write` -> public write invitation).
- [ ] 7. Manual matrix + owner review (AC6, AC7). Owner runs the dev server; implementer requests screenshots or owner check at 320/390/768/1024/1440, light/dark, reduced motion on (OS setting or gallery motion override), signed out and signed in, plus navbar at 320 signed out (Sign in on one line, Write only in menu). Record outcome in the PR description. AC7 is done only when the owner approves copy + layout.

## Files Touched
- src/app/layouts/navbar.logic.ts
- src/app/layouts/Navbar.tsx
- src/app/layouts/shell.test.tsx
- src/app/layouts/Navbar.mobile.test.tsx
- src/Routes.tsx
- src/pages/Write.tsx (new)
- src/features/write/pages/WritePage.tsx (new)
- src/features/write/pages/WritePage.test.tsx (new)
- src/features/write/write.copy.ts (new)
- src/features/auth/utils/returnDestination.ts (new)
- src/features/auth/utils/returnDestination.test.ts (new)
- src/features/auth/utils/googleSso.test.ts
- src/features/auth/pages/RegisterPage.tsx
- src/features/auth/pages/LoginPage.tsx
- src/features/auth/pages/VerifyEmailPage.tsx
- src/features/auth/pages/VerifyEmailPage.test.tsx
- scripts/seo/urls.mjs, scripts/seo/urls.test.mjs
- scripts/seo/server.mjs, scripts/seo/server.test.mjs
- scripts/seo/render.mjs, scripts/seo/render.test.mjs
- scripts/seo/feeds.mjs, scripts/seo/feeds.test.mjs
- design-system/pages/write.md (new), design-system/pages/README.md
- docs/agent-guides/design-system.md, docs/agent-guides/project-reference.md

## Patterns to Follow
- Page shell + motion: `src/features/contact/pages/ContactPage.tsx:39-61` (Section, Eyebrow, Heading display + Typeset); `src/features/about/pages/AboutPage.tsx:125-170` (SignalRoute pace="position", SignalLine, SignalTarget, Reveal).
- Thin route wrapper: `src/pages/Contact.tsx:1`; lazy route `src/Routes.tsx:8-9,52-53`.
- Static-markup page test: `src/features/contact/pages/ContactPage.test.tsx:15-41`.
- Navbar auth mock + permission table: `src/app/layouts/shell.test.tsx:204-255`; jsdom menu test: `src/app/layouts/Navbar.mobile.test.tsx:1-65`.
- Return state: `src/components/ProtectedRoute.tsx:29`, `src/features/auth/pages/LoginPage.tsx:96-97`.
- Static SEO route: `scripts/seo/urls.mjs:204-211`, `scripts/seo/server.mjs:368-377`, `scripts/seo/urls.test.mjs:99-102`.
- Pure logic beside the component: `src/app/layouts/navbar.logic.ts:34-44`.

## Risks
- 320px header overflow if "Write" joins "Sign in" in the bar → hidden below `sm`, offered in the mobile menu; check the B-1 test (`shell.test.tsx:172`) still passes.
- `render.mjs:189` silently renders the About body for an unknown route → explicit `render.test.mjs` assertion on `write`.
- AI-training line stated as fact while `renderRobots` (`feeds.mjs:47-51`) is `Allow: /` for everyone → line ships only with the signal (Open Question 1).
- Stored return path abused as an open redirect → always pass through `normalizeRedirectTo` (`googleSso.ts:3-17`) on write and read.
- Members without permission click "Start writing" and meet the ProtectedRoute panel → depends on E0-BE-01 release order; spec says they ship together.
- Lazy route chunk breaks build → `yarn build` gate (route change).

## Verification
- `rtk yarn test src/app/layouts src/features/write src/features/auth`
- `rtk yarn test scripts/seo`
- `rtk yarn test`
- `rtk yarn lint`
- `rtk yarn format`
- `rtk yarn coverage:design-system` (no new shared component expected; must stay clean)
- `rtk yarn build`
- Manual: step 7 matrix; owner approval recorded (AC7).

## ADR
**ADR-1 Return destination across the email-verification detour**
- Decision: remember `/blog-editor` in localStorage on the register-pending branch; VerifyEmailPage falls back to it; Login clears it after success.
- Drivers: AC4 must hold for the emailed link, which is a fresh document load; no backend contract change in this ticket.
- Alternatives: backend adds `redirect_to` to the verification link (contract change, belongs to BE); sessionStorage (not shared with the new tab the mail client opens); accept landing on `/` (fails AC4).
- Why chosen: FE-only, same validation as SSO, small.
- Consequences: works in the same browser only; a link opened on another device lands on `/` after sign-in. Documented in the test name and PR.

**ADR-2 Who sees "Write" and where it goes**
- Decision: everyone sees "Write"; `/blog-editor` only for signed-in users with `content:manage:own`, everyone else (signed out, or signed in without the permission) → `/write`.
- Drivers: spec "visible to everyone"; the shell rule that members are never sent to an action the API refuses (`shell.test.tsx:221-227`).
- Alternatives: hide for signed-in members (breaks "visible to everyone"); send members to `/blog-editor` (lands on the refusal panel).
- Consequences: the permission table test changes from "absent" to "links to /write" for non-writers.

## Open Questions
1. Where does the AI-training request signal live (robots.txt `Disallow` for GPTBot/CCBot/Google-Extended etc. in `renderRobots`, or a meta tag), and which ticket ships it? Nothing in this repo emits it today. Blocking for the AI-training line.
2. Section 3 has no link because the "Connect AI agent" page is E3. Confirm no link (or a link to docs) is wanted for now.


## Owner-Side Decisions on Open Questions (2026-11-28)
Recorded by the orchestrator. The owner waived interviews and asked for the recommended option on each point; these override anything above that conflicts.
- The AI-training line is true in production because Cloudflare's managed robots.txt adds `Content-Signal: ... ai-train=no` and disallows training crawlers; nothing in this repo emits it. Keep the line, worded as a request signal, and add a code comment naming that dependency.
- Section 3 has no link until the E3 "Connect AI agent" page exists.
- Signed-in users without write permission see "Write" leading to `/write`: accepted.
- Return-to-editor is kept in local storage; a verification link opened on another device lands on Home: accepted.
- Proposed copy goes to the owner in the preview before the ticket is done.

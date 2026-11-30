# Plan: E3-FE-04 — "AI agent connections" page in the profile

Spec: `.omc/specs/deep-interview-e3-fe-04-mcp-connections.md`. Bundle B3-FE-3 `author-pages` (wave 1) with E3-FE-05; this ticket first. Contract: E3-BE-04 API Contract. Line numbers are on `epic-horizon-e3` @ `06e9109`.

## Requirements Summary
- `mcpUrl` in runtime config.
- Connections API client (list, disconnect) and pure presentation logic.
- `/profile/:username/ai-agents` page: setup section, list, inline disconnect confirmation, all states.
- Profile header entry link; gateway private-path test.

## Acceptance Criteria
1. AC1 — Route, redirect, own data only.
2. AC2 — Setup section.
3. AC3 — List rows as text.
4. AC4 — Disconnect flow incl. 404 as done.
5. AC5 — States and accessibility (owner by eye).
6. AC6 — All gates pass.

## Implementation Steps
Test-first: each step writes the named tests, sees them fail, then implements.

- [ ] 1. Config, API and logic (AC2-AC4). `src/config/runtime.ts:7-21`: return `mcpUrl` alongside `beHost` (`import.meta.env.MCP_URL` trimmed when set; localhost -> `http://127.0.0.1:8090/mcp`; else `https://blog-mcp.connortran.io.vn/mcp`). `src/features/mcp-connections/mcpConnections.types.ts` (new): `ApiMcpConnection` exactly as the contract; `McpConnection { clientId; name; host; scope; connectedAt; lastUsedAt; activeSessions }`. `mcpConnections.api.ts` (new): `listMcpConnections({ signal })` -> `apiService.get('/users/me/mcp-connections', undefined, { signal })`; `disconnectMcpConnection(clientId)` -> `apiService.delete('/users/me/mcp-connections/' + encodeURIComponent(clientId))` (`src/core/services/api.service.ts:84-86`; 204 handled at `:200`). `mcpConnections.logic.ts` (new, pure): `toMcpConnection(api)` (drops rows without a string `client_id`; empty name -> "Unnamed app"), `scopeText(scope)`, `sessionsText(n)` (none for 1), `connectionDates(conn, now)` (`Intl.DateTimeFormat`/`Intl.RelativeTimeFormat('en')`), `setupSnippets(url)` (the four snippets), `disconnectCopy(conn)` (fields for `DestructiveAction`), `disconnectOutcome(error | null)` -> `'done' | 'already-gone' | 'failed'`. Tests `src/config/runtime.test.ts` (new): `uses MCP_URL when set`, `uses the local MCP address on localhost`, `uses the production address elsewhere`; `mcpConnections.api.test.ts`: `lists from /users/me with the signal`, `encodes the client id in the delete path`; `mcpConnections.logic.test.ts`: `maps a row and names an empty app Unnamed app`, `describes blog:write in plain words and keeps an unknown scope raw`, `omits the sign-in count for one session`, `builds the four snippets with the address`, `treats 404 on disconnect as already gone`, `treats 500 and status 0 as failed`.
- [ ] 2. Page hook (AC1, AC4). `src/features/mcp-connections/useMcpConnections.ts` (new): loads on mount with an `AbortController` (aborted on unmount), `retry()`, `startDisconnect(id)`, `cancelDisconnect()`, `confirmDisconnect()` (one at a time; on `done`/`already-gone` refetch and set a status message; on `failed` keep the confirmation with the error; 401 left to the session flow; 403 message by server text). Tests `useMcpConnections.test.tsx` (jsdom, api mocked): `loads the caller's connections once`, `aborts on unmount`, `refetches after a disconnect`, `refetches and reports already disconnected on 404`, `keeps the confirmation open with the error on failure`, `allows one disconnect at a time`, `shows the website-only message on 403 from an MCP token`.
- [ ] 3. Page and route (AC1-AC5). `components/AgentSetupSection.tsx` (new): address and snippets in `CodeBlock` with `code` set (`src/design-system/patterns/reader/CodeBlock.tsx:41-55`). `components/ConnectedAppsList.tsx` (new): rows, "via host", dates, Disconnect button named with the app, inline `DestructiveAction` (`src/design-system/patterns/data/DestructiveAction.tsx:34-56`), focus management (focus the confirmation on open; return to the row's button or the list heading on close), `Reveal`/`LayoutTransition` under the motion policy, mounted polite status region. `pages/McpConnectionsPage.tsx` (new): redirect when `params.username !== user.username` (`<Navigate replace to=... />`), composes both sections and the states. `src/pages/McpConnections.tsx` (thin wrapper). `src/Routes.tsx:100-115`: route `/profile/:username/ai-agents` inside `ProtectedRoute` (no permission), placed before the `blog/:id` route. `src/features/profile/components/ProfileHeaderCard.tsx:150-161`: `identityAction` becomes a `Stack` with the existing "Edit profile" button and an `ActionLink` "AI agent connections" to `/profile/{username}/ai-agents` (`FiCpu` icon). Tests `McpConnectionsPage.test.tsx` (static markup + jsdom for redirect): `renders the setup section with the address`, `renders a row with name, via host, dates and scope text`, `renders an app name containing markup as text`, `renders the empty state`, `renders the list error with Try again while setup stays`, `redirects another username to the signed-in user's page`; `ConnectedAppsList.test.tsx`: `names each Disconnect button with the app`, `opens the confirmation with the effect copy`; `src/Routes.test.tsx` > `guards /profile/:username/ai-agents behind sign-in`; `ProfileHeaderCard.test.tsx` > `links to AI agent connections`.
- [ ] 4. Gateway test (AC1). No gateway code change: `/profile/*` is private (`scripts/seo/urls.mjs:186-191`). `scripts/seo/urls.test.mjs` > `treats /profile/{name}/ai-agents as private and noindex-nofollow`. Do not run Prettier over `scripts/seo`.
- [ ] 5. Ledger and docs (AC6). Rows for `McpConnectionsPage.tsx` (page-composition), `AgentSetupSection.tsx`, `ConnectedAppsList.tsx` (account-identity-pattern), owner `E3-FE-04`; updated row for `ProfileHeaderCard.tsx`; regenerate `design-system/coverage-report.md`; `design-system/pages/profile.md` (AI agent connections page); `docs/agent-guides/project-reference.md` (route, Source Map `src/features/mcp-connections`, `MCP_URL`); `docs/agent-guides/domain.md` (connections are per user, disconnect effect, MCP tokens cannot manage connections).

## Files Touched
src/config/runtime.ts; src/config/runtime.test.ts (new); src/features/mcp-connections/mcpConnections.types.ts (new); src/features/mcp-connections/mcpConnections.api.ts (new); src/features/mcp-connections/mcpConnections.api.test.ts (new); src/features/mcp-connections/mcpConnections.logic.ts (new); src/features/mcp-connections/mcpConnections.logic.test.ts (new); src/features/mcp-connections/useMcpConnections.ts (new); src/features/mcp-connections/useMcpConnections.test.tsx (new); src/features/mcp-connections/components/AgentSetupSection.tsx (new); src/features/mcp-connections/components/ConnectedAppsList.tsx (new); src/features/mcp-connections/components/ConnectedAppsList.test.tsx (new); src/features/mcp-connections/pages/McpConnectionsPage.tsx (new); src/features/mcp-connections/pages/McpConnectionsPage.test.tsx (new); src/pages/McpConnections.tsx (new); src/Routes.tsx; src/Routes.test.tsx; src/features/profile/components/ProfileHeaderCard.tsx; src/features/profile/components/ProfileHeaderCard.test.tsx; scripts/seo/urls.test.mjs; design-system/component-inventory.md; design-system/coverage-report.md (generated); design-system/pages/profile.md; docs/agent-guides/project-reference.md; docs/agent-guides/domain.md

## Patterns to Follow
- Feature API module over `apiService`: `src/features/oauth/oauth.api.ts:11`; abort on unmount: `src/features/search/useSiteSearch.ts`.
- Destructive confirmation that leaves the row to the server: `src/design-system/patterns/data/DestructiveAction.tsx:1-19,34-56`.
- Copyable blocks: `src/design-system/patterns/reader/CodeBlock.tsx:41-55`.
- Profile header actions: `src/features/profile/components/ProfileHeaderCard.tsx:150-174`.

## Risks
- **Look-alike app names:** names are chosen by whoever registered the client; "via {host}" sits beside every name and in the confirmation subject.
- **Address not confirmed:** the production MCP address comes from the backend's example env, not from a deployed config (Open Question); a wrong value breaks only the setup snippets.
- **Optional MCP shared secret:** if production sets `MCP_AUTH_TOKEN` (backend `docs/writer-mcp.md:66`), third-party agents cannot connect with the address alone; the owner confirms it is unset.
- **Exchange/disconnect window:** an authorization finishing during a disconnect can leave one new session (E3-BE-04 OQ1); it shows up in the list after refetch.
- Shared files with other E3 FE tickets and merge order (B3-FE-1, B3-FE-2, then B3-FE-3, then B3-FE-4):
  - `ProfileHeaderCard.tsx`, `ProfileHeaderCard.test.tsx` — E3-FE-01 adds "Import a post" in `actions`. B3-FE-1 merges first.
  - `Routes.tsx`, `Routes.test.tsx` — E3-FE-01 (`/blog-editor/import`), E3-FE-05 (`/blog-editor/published`, same bundle, after this ticket).
  - `scripts/seo/urls.test.mjs` — E3-FE-01 (private import path test).
- Shared with E2 FE work: `ProfileHeaderCard.tsx` and `Profile.tsx` (E2-FE-01 "Reading preferences" beside "Edit profile" at the same lines), `Routes.tsx` and `urls.test.mjs` (E2-FE-05 `/notifications`, E2-FE-06), `UserMenu.tsx` is not touched here (E2-FE-05 owns it). Rebase on `epic-horizon-e2` after the E2 FE bundles merge and keep all three identity actions.
- **Address not configured:** `BE_MCP_URL` is the only source (the `BE_` prefix is what `vite.config.ts` exposes); with none set outside localhost the setup section says so and shows no snippets. The owner sets it before release. Codex and claude.ai steps are generic sentences until verified; Claude Code and Cursor snippets were checked against their current docs.
- **DestructiveAction heading level:** the confirmation's title is an `h2` (a design-system limit), one level above where a row's own sub-heading would sit.

## Verification
`yarn test src/features/mcp-connections src/config src/features/profile src/Routes.test.tsx` ; `yarn test scripts/seo` ; `yarn test` ; `yarn tsc --noEmit` ; `yarn lint` ; `yarn format` ; `yarn coverage:design-system` ; `yarn build`. Never run Prettier over `scripts/seo`. Run test commands in the foreground; never write wait/poll loops (until/while with pgrep or sleep). Owner, against a backend with E3-BE-04: connect Claude Code with the snippet (consent screen, then the app appears with "via"); connect a second app; disconnect one (the agent's next tool call fails at once; the other keeps working); disconnect again from a stale tab (already disconnected message); open `/profile/someone-else/ai-agents` (redirects to your own); a member account sees the page; after `yarn build` + `yarn preview:meta` the page carries `noindex, nofollow`; 320/768/1440 px, light and dark, reduced motion, keyboard only, VoiceOver.

## ADR
- Decision: a profile sub-page under the already-private `/profile/` prefix with setup instructions and an inline destructive confirmation; the MCP address comes from runtime config.
- Drivers: no new gateway path; the user-chosen app name is untrusted; the server decides what was revoked.
- Alternatives: a top-level `/settings/ai-agents` (new private path, new nav entry); a modal on the profile (cramped for the setup snippets); optimistic row removal (the design system's destructive pattern forbids it).
- Why chosen: reuses the private prefix and existing patterns; the list always reflects the server.
- Consequences: the page URL carries the username, which is ignored for data.
- Follow-ups: link the page from `/write`'s MCP step and from the consent screen's success path if the owner wants.

## Open Questions
- Production MCP address `https://blog-mcp.connortran.io.vn/mcp` (from the backend's `.env.example`). Recommendation: confirm before release; override with `MCP_URL` if different.
- Route `/profile/:username/ai-agents` (private through the existing prefix) rather than a new top-level path. Recommendation: yes.
- The Codex snippet (`~/.codex/config.toml` `[mcp_servers.horizon_writer] url = ...`). Recommendation: verify against Codex's current documentation at implementation time; drop the snippet and keep the generic sentence if it differs.
- Show the page to members too. Recommendation: yes; the backend allows every role.


## Owner-Side Decisions on Open Questions (2026-11-30)
Recorded by the orchestrator under the owner's standing instruction to take the recommended option on every open question; these override anything above that conflicts.
- Schema S3 exactly as recorded in IMPLEMENTATION_PLAN.md section 6 (migration 000028, owned by B3-BE-2); no other schema change in E3.
- Every open question in this plan takes the recommendation written in it.
- E3 code starts only after the E2 bundles have merged into epic-horizon-e2; each E3 bundle branch is cut from the then-current epic-horizon-e3 after merging epic-horizon-e2 into it, so migrations stay in order (000025-000027 before 000028).
- Anything that can only be confirmed on production (the public MCP address, the Codex snippet, YouTube player behaviour) is listed for the owner and never guessed into code; the MCP address comes from existing configuration.
- Run test commands in the foreground with a -timeout; never write wait/poll loops (until/while with pgrep or sleep).

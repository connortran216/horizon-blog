# Spec: E3-FE-04 — "AI agent connections" page in the profile

## Metadata
- Epic / Bundle: E3 / B3-FE-3 `author-pages` (wave 1, with E3-FE-05; this ticket first)
- Type: brownfield
- Base: `epic-horizon-e3` @ `06e9109` (E0 + E1 code, E2 plans; E2 FE code is built in parallel)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E3-BE-04 (`GET /users/me/mcp-connections` -> 200 `{data: [{client_id, client_name, redirect_host, scope, connected_at, last_used_at, active_sessions}]}`, at most 100, newest use first, only the caller's active OAuth sessions; `DELETE /users/me/mcp-connections/{client_id}` -> 204, 404 `Connection not found` for unknown, not-yours or already disconnected; both `profile:manage:self` (every role); 401; 403 `Access denied` or `Manage AI connections from the Horizon website` for MCP tokens; disconnect revokes that app's sessions, refresh tokens and unused codes for this user, and its access token stops working at once)

## Goal
A signed-in person finds, from their profile, one page that tells them how to connect an AI agent (Claude, Codex, Cursor) to Horizon through the Writer MCP, and lists the apps they already approved with when each was connected and last used. They can disconnect one after a confirmation that says exactly what stops.

## Decisions
- **Route:** `/profile/:username/ai-agents`, lazy, inside `ProtectedRoute` with no permission (the backend needs `profile:manage:self`, which every role holds; same gate as the profile itself, `src/Routes.tsx:100-107`). The page always shows the **signed-in** user's connections (the API is `/users/me/...`); when `:username` is not the signed-in user's username it redirects (`replace`) to the user's own path, so a shared link never suggests it shows someone else's apps. The gateway already serves every `/profile/*` path as private `noindex-nofollow` (`scripts/seo/urls.mjs:186-191`); no new private path is needed and a test pins this one.
- **Entry:** an `ActionLink` "AI agent connections" in the profile header's identity actions, beside "Edit profile" (`src/features/profile/components/ProfileHeaderCard.tsx:150-161`), for every owner (members too: connecting is allowed for any role; the MCP only lets them do what their role allows).
- **MCP address:** the frontend has no setting for it today (only the API host, `src/config/runtime.ts:7-21`). `getRuntimeConfig()` gains `mcpUrl`: `import.meta.env.MCP_URL` when set, else `http://127.0.0.1:8090/mcp` on localhost (backend `docs/writer-mcp.md:129-132`), else `https://blog-mcp.connortran.io.vn/mcp` (backend `.env.example:109` `MCP_PUBLIC_URL` + the `/mcp` route, `internal/writer_mcp/server.go:66`). Open Question: confirm the production address.
- **Setup section:** the address in a `CodeBlock` with Copy (`src/design-system/patterns/reader/CodeBlock.tsx`), then three short entries, each a sentence and a copyable snippet: Claude Code `claude mcp add --transport http horizon-writer {url}`; claude.ai "Settings > Connectors > Add custom connector, paste the address"; Cursor `~/.cursor/mcp.json` with `{"mcpServers": {"horizon-writer": {"url": "{url}"}}}`; Codex `~/.codex/config.toml` with `[mcp_servers.horizon_writer]` / `url = "{url}"` (Open Question: verify against Codex's current docs before release). A closing line: "Your agent opens Horizon and asks you to approve it; you can disconnect it here at any time." The consent screen itself is unchanged (`src/features/oauth/pages/McpAuthorizePage.tsx`).
- **List:** one row per app: `client_name` as text plus "via {redirect_host}" beside it (any app can call itself "Claude", E3-BE-04 D2), "Connected {date}", "Last used {relative} ({absolute})", "{n} active sign-ins" only when `active_sessions > 1`, and the scope in plain words ("Can write and publish on your account" for `blog:write`; any other scope shown as its raw value). All strings rendered as React text. Rows in the order the API returns.
- **Disconnect:** "Disconnect" on a row opens the design system's `DestructiveAction` inline under that row (`src/design-system/patterns/data/DestructiveAction.tsx:34-56`; it confirms and hands the decision back, never removes the row itself). Confirm sends `DELETE /users/me/mcp-connections/{encodeURIComponent(client_id)}`; 204 -> refetch the list and announce; **404 -> treated as already disconnected**: refetch and say so; other errors keep the confirmation open with the error. Only one disconnect at a time.
- **client_id path safety:** the id comes from the API; it is URL-encoded anyway and never interpolated into anything but the path.

## Constraints
- No backend change; no new dependency.
- Release: B3-FE-3 reaches production only after B3-BE-3 (E3-BE-04) is deployed. Against an older backend the list answers 404 and the page shows the list error state while the setup section still works.
- Design system: `ContentContainer`, `Section`, `Heading`, `Text`, `CodeBlock`, `Surface`, `Button`, `ActionLink`, `DestructiveAction`, `EmptyState`, `ErrorState`, `RetryAction`, `PanelLoading`; Dawn: `Reveal` for the list, `LayoutTransition` when a row leaves, under `useMotionPolicy`. Ledger rows for new files; `yarn coverage:design-system` clean.
- Interface copy in English.

## Non-Goals
- Renaming apps, per-app scopes, an admin view, showing other users' apps, connection history, changing the consent screen, vendor logos.

## States
| State | Behaviour |
|---|---|
| Guest | `ProtectedRoute` redirects to `/login` with `from` |
| Other username in the URL | Redirect to the signed-in user's `/profile/{own}/ai-agents` |
| Loading | Setup section rendered; list area `PanelLoading` |
| Empty | `EmptyState` "No AI apps are connected yet." |
| List | Rows as above |
| List error / offline | `ErrorState` + Try again; setup section unaffected |
| Disconnecting | Confirm button busy; other rows' Disconnect disabled |
| 204 | List refetched; status "Disconnected {name}." |
| 404 on disconnect | List refetched; status "{name} was already disconnected." |
| 403 | "You can manage AI connections only from the Horizon website." (MCP-token message) or the generic access message |
| 401 | Session flow signs out |
| Other failure | Error inside the confirmation; it stays open |
| 429 (general limiter; no route-specific limit) | List: `ErrorState` with "Too many requests. Try again in {n} seconds."; disconnect: same text inside the confirmation (`ApiError.retryAfterMs`) |
| Leaving the page | The list request is aborted; an in-flight disconnect is not (it is the user's confirmed action) |

## Proposed Copy
- Page: eyebrow "Your account", h1 "AI agent connections", lead "Let an AI agent you already use draft and edit on Horizon. You approve each app, and you can disconnect it here."
- Setup: heading "Connect an agent"; "Horizon Writer MCP address"; entries "Claude Code", "Claude (claude.ai)", "Cursor", "Codex" with the snippets in Decisions; closing line as in Decisions.
- List: heading "Connected apps"; row texts "via {host}", "Connected {date}", "Last used {relative}", "{n} active sign-ins", "Can write and publish on your account".
- Disconnect (`DestructiveAction` fields): action "Disconnect {name}", subject "{name} (via {host})", consequence "It stops working with your Horizon account right away, on every device where you approved it. Drafts and posts it already wrote stay. To use it again, connect it again and approve it.", cancel label from the component ("Keep it").
- Empty: "No AI apps are connected yet." next action "Use the address above in your agent to connect one."
- Errors: "Connected apps couldn't load." / "You can manage AI connections only from the Horizon website." / "Couldn't disconnect {name}. Try again."
- Status: "Disconnected {name}." / "{name} was already disconnected."
- Profile entry: "AI agent connections".

## Accessibility and Responsive
- `main` with h1; sections with h2; the list is a `ul` of `li`; each Disconnect button's name includes the app name ("Disconnect Claude").
- The confirmation receives focus when it opens and returns focus to the row's Disconnect (or the list heading if the row left) when it closes.
- Status messages in a mounted polite region.
- Snippets scroll inside their block at 320 px; rows stack their details below the name under `sm`.
- A human checks by eye: 320, 768, 1440 px with 0, 1 and 5 apps; light and dark; reduced motion; keyboard only through Disconnect and Keep it; VoiceOver.

## Acceptance Criteria
- [ ] AC1 — Route private in app and gateway; another username redirects to the user's own page; the API path is always `/users/me/mcp-connections`.
- [ ] AC2 — Setup section with the configured address and four copyable snippets.
- [ ] AC3 — List rows show name, "via host", dates, sign-in count and scope text, all as text.
- [ ] AC4 — Disconnect confirms with the effect copy, sends one encoded DELETE, refetches on 204 and on 404, keeps the confirmation open on other errors.
- [ ] AC5 — States table, keyboard, focus return, names, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC6 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

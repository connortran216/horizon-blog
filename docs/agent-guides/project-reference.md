# Project Reference

Use this guide when you need repo map, route, stack, or configuration facts.

## Summary

- Horizon Blog is a personal playground blog for life, experience, and tech writing.
- The frontend demonstrates DI, repository/service patterns, and SOLID practices.
- Stack: React 18, TypeScript 5, Vite 6, Chakra UI 2, React Router DOM 6, Milkdown/Crepe.
- Design language is Obsidian-inspired and Chakra-based.

## Root Map

- `AGENTS.md`: short agent operating guide.
- `docs/agent-guides/`: deeper agent reference split by topic.
- `README.md`: project overview and quick start.
- `design-system/MASTER.md`: design-system source of truth.
- `DESIGN_SYSTEM.md`: compatibility entry point.
- `api-docs.json`: backend API reference snapshot.
- `index.html`: Vite entry HTML.
- `vite.config.ts`: Vite config.
- `package.json`: scripts and dependencies.
- `package-lock.json`: legacy lockfile; do not update with npm.
- `public/`: static assets.
- `src/`: frontend source.
- `server/`: backend placeholder; do not touch unless requested.

## Source Map

- `src/App.tsx`: app shell and providers.
- `src/Routes.tsx`: route definitions.
- `src/app/layouts/`: app chrome and shell.
- `src/components/`: shared UI, editor, reader, animation, and layout compatibility components.
- `src/config/`: runtime and editor configuration.
- `src/context/`: global React context, including auth.
- `src/core/`: DI, services, repositories, domain types, and core utilities.
- `src/features/`: feature-owned pages, hooks, components, types, and API adapters.
- `src/features/onboarding/`: onboarding dialog and gate (`OnboardingGate`, `useOnboardingFlow`, step components), the `ReadingPreferencesDialog` the profile opens, and the pure account sync rules (`accountSync.logic.ts`). `src/context/AccountPreferencesContext.tsx` applies and writes the account's language order and theme.
- `src/features/notifications/`: in-app notifications (`GET /notifications`, `/notifications/unread-count`, `POST /notifications/:id/read`, `/notifications/read-all`): API adapter, service (maps groups, builds links with the shared helpers), `notificationCount.logic.ts` and `NotificationCountContext.tsx` (the per-tab poller mounted in `App.tsx`), `useNotificationsPage.ts`, and the `NotificationBell`, `NotificationList`, `NotificationItem` and `NotificationsPage` that `Navbar.tsx` and `Routes.tsx` mount.
- `src/features/import/`: import a post (`POST /posts/import/url` JSON `{url}`; `POST /posts/import/markdown` multipart `file` and optional `original_url`): API adapter (`import.api.ts`), pure rules and copy (`import.logic.ts`), `useImportPost` (viewer-keyed state, one request, Retry-After waits), `ImportForm`, `ImportWaiting`, `ImportReportNotice` and `ImportPostPage`. `src/core/utils/original-source.mjs` is the one rule for showing an `original_url`, shared with the SEO gateway.
- `src/features/mcp-connections/`: the AI agent connections page (`GET /users/me/mcp-connections`, `DELETE /users/me/mcp-connections/:client_id`): API adapter, pure `mcpConnections.logic.ts` (mapping, copy, setup snippets, outcomes), `useMcpConnections.ts` (viewer-keyed state, one disconnect at a time), `AgentSetupSection`, `ConnectedAppsList` and `McpConnectionsPage`. The Writer MCP address comes from `getRuntimeConfig().mcpUrl` (`BE_MCP_URL`; `http://127.0.0.1:8090/mcp` only on a local development host; otherwise `null` and the setup section says the address is not configured yet).
- `src/features/feed/`: the personal lists (`GET /feed/for-you`, `GET /feed/following`): API adapter, service, URL and divider rules (`feedQuery.logic.ts`), `usePersonalFeed`, `useFeedTab`, and the `FeedTabs` and `FeedEmptyStates` that Home and `/blog` mount.
- `src/features/search/`: the navbar search (`GET /search`): API adapter, service, query rules, `useSiteSearch`, and the `NavbarSearch` palette, `SearchPanel` and `SearchResults` that `src/app/layouts/Navbar.tsx` mounts.
- `src/pages/`: thin route entry points.
- `src/theme/`: Chakra theme.
- `src/utils/`: helper utilities.

## Routes

- `/` -> Home. A signed-in reader's `?feed=for-you|following` switches the Signature and grid to that feed (Latest has no param).
- `/blog` -> Blog archive. Filters live in the query string: `q`, `tags`, `page`, `topic` (a slug), `language` (`en` | `vi`) and `sort` (`latest` default | `most_read`); defaults are never written, any change clears `page`, and a `language`, `sort` or non-slug `topic` the backend would refuse is removed from the URL and never sent (`src/features/blog/blogArchiveQuery.logic.ts`). With `q` or tags the archive asks `/search/posts` (`topic`, `language`, no `sort`); otherwise `/posts/summaries`. The gateway keeps every filtered `/blog` URL `noindex-follow` with canonical `/blog`. A signed-in reader's `feed=for-you|following` shows that personal list instead (filters removed and hidden); the gateway treats it like any other query.
- `/blog/:id` -> Blog detail.
- `/series` -> Public Series discovery index.
- `/series/:slug` -> Public ordered Series containing published blogs.
- `/authors/:authorName` -> Author archive. Canonical form is `/authors/{name-slug}-{code}` (`src/core/utils/public-author-code.mjs`, shared with `scripts/seo`); the code alone identifies the author. `/authors/{name-slug}`, `/authors/{id}` and a wrong name part redirect to it (app: replace navigation; gateway: 301).
- `/tags/:tag` -> Tag page: the published blogs carrying one tag, with the `/blog` cards and pagination. The tag is URL-encoded (`toPublicTagPath` in `src/core/utils/public-tag-path.mjs`, shared with `scripts/seo`; never hand-build a `/tags/` path). The app and the gateway read the tag from the raw path with `decodePublicTagSegment`; a malformed percent sequence is not found. Tags appear as links on the post header and on post cards, Signature and Featured stories; the `/blog` filter chips stay buttons. The sitemap lists tags with at least 3 published posts, and the gateway serves thinner tag pages `noindex`.
- `/topics/:topic` -> Topic page: a topic's name, description, post count, top authors and published blogs, with the `/blog` cards and pagination. A topic is addressed by its slug (`isTopicSlug`, `toPublicTopicPath`, `toTopicApiPath` in `src/core/utils/public-topic-path.mjs`, shared with `scripts/seo`; never hand-build a `/topics/` path). The app and the gateway read the slug from the raw path with `resolvePublicTopicSegment`; anything that is not a slug is unknown (no request, gateway 404) and a non-canonical spelling redirects to the slug. The gateway serves hidden and empty topics `noindex`; the sitemap lists visible topics with at least one published blog.
- `/contact` -> Contact.
- `/about` -> About.
- `/write` -> Public write invitation (sign-up lead-in; signed-in users go on to the editor).
- `/login` -> Login.
- `/login/callback` -> Login callback.
- `/register` -> Register.
- `/forgot-password` -> Forgot password.
- `/reset-password` -> Reset password.
- `/verify-email` -> Verify email or request a replacement verification link.
- `/feed.xml` -> RSS (gateway only). `/feed.xml?lang=en|vi` lists one language; any other `lang` value is a gateway 404, with no backend request. Language feeds are cached per language by the gateway client and are linked from every page head with `hreflang`.
- `/blog-editor` -> Blog editor, protected.
- `/blog-editor/import` -> Import a blog from a link or a Markdown file as a draft (then opens it in the editor with a one-time report), protected by `content:manage:own`. Private through the `/blog-editor/` prefix in the SEO gateway.
- `/blog-editor/publish` -> Publish or schedule a blog and optionally assign it to one owned series, protected.
- `/blog-editor/published?id=` -> After-publish screen (link, Share, shared-card preview, next actions), protected by `content:manage:own`; a draft redirects to the publish page. Private through the `/blog-editor/` prefix in the SEO gateway. `src/features/editor/published/` holds its logic, hook, `SharedCardPreview` and page.
- `/series/manage` -> Create, edit, order, and delete owned series, protected.
- `/analytics` -> Author analytics overview, protected.
- `/analytics/blog/:id` -> Author blog analytics detail, protected.
- `/notifications` -> Notifications (grouped list, mark read, mark all, Show older), protected by sign-in only. Private in the SEO gateway (`noindex, nofollow`, no canonical, not prerendered; `scripts/seo/urls.mjs`).
- `/admin/access` -> Access management (assign roles), protected by `roles:assign`.
- `/admin/topics` -> Topic administration (list, add, edit, hide/show; no delete), protected by `taxonomy:manage`. The SEO gateway treats every `/admin/` path as private.
- `/profile/:username` -> Profile, protected.
- `/profile/:username/blog/:id` -> Profile blog detail, protected.
- `/profile/:username/ai-agents` -> AI agent connections (setup snippets, connected apps, Disconnect), protected by sign-in only; another username redirects to the signed-in user's own path. Private through the `/profile/` prefix in the SEO gateway.

## Protected Routes

- `ProtectedRoute` checks auth status and user.
- Loading auth state should show shared `LoadingState`, not a raw spinner.
- Unauthenticated users redirect to `/login` and preserve destination.
- Protected routes cover authoring, series management, analytics, and profile content.

## Configuration

- `.env.development` and `.env.production` exist.
- Do not add new env files without agreement.
- Runtime API config lives in `src/config/runtime.ts`.
- Editor config lives in `src/config/editor.config.ts`.
- Crepe config lives in `src/config/crepe.config.ts`.

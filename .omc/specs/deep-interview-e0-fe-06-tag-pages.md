# Spec: E0-FE-06 — Tag pages and clickable tags

## Metadata
- Epic / Bundle: E0 / B0-FE-3 `public-urls`
- Type: brownfield
- Generated: 2026-11-28
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval

## Goal
Every tag shown on a post leads somewhere. `/tags/:tag` lists the published posts with that tag and is a search landing page.

## Decisions
- New public route `/tags/:tag`, where `:tag` is the tag name URL-encoded (tags are hyphenated after E0-BE-05).
- The page shows the tag name, the number of posts, and the posts as the same cards and pagination used on `/blog`, loaded from `GET /posts/summaries?tags=`.
- Tags are links to their page wherever they appear as tags: post detail header, post cards, Signature post. The "+N more" overflow keeps its current behaviour.
- The filter chips on `/blog` keep filtering in place; they are not turned into links.
- A tag with no published post, or an unknown tag, shows the existing empty state with a link back to `/blog`; the gateway serves it as not found.
- SEO gateway: title, description, canonical and `BreadcrumbList`/`CollectionPage` data per tag page; pagination uses the same canonical rules as `/blog`.
- Sitemap lists tag pages for tags with at least 3 published posts. Tag pages below that threshold are served `noindex` so thin pages do not dilute the site.

## Constraints
- No backend change: the `tags` filter and `GET /tags` already exist.
- Depends on E0-BE-05 only for data quality, not for code.
- Built from existing design-system patterns; no new card or list pattern.
- Language priority and topic pages arrive in E1 and must be able to reuse this page's list.

## Non-Goals
- Topic pages (`/topics/:topic`, E1).
- A tag index page listing all tags.
- Following a tag.

## Acceptance Criteria
- [ ] AC1 — `/tags/:tag` lists that tag's published posts, newest first, with working pagination and the post count.
- [ ] AC2 — Tags on post detail, post cards and the Signature post link to their tag page; links work with modified click and keyboard.
- [ ] AC3 — `/blog` chip filtering is unchanged.
- [ ] AC4 — Unknown or empty tag: empty state in the app, not found from the gateway.
- [ ] AC5 — Gateway metadata is correct per tag page; the sitemap contains only tags with at least 3 published posts; pages below the threshold carry `noindex`.
- [ ] AC6 — Works at 320 to 1440 px, light and dark.
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn build` pass.

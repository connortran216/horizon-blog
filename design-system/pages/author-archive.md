# Author Archive

## Intent

The public author archive is a reader-facing identity surface for discovering one author's published writing.

It should feel editorial and personal, not like the protected profile workspace.

## Covered Routes

- `/authors/:authorName` (canonical `/authors/{name-slug}-{code}`)

The page resolves the backend id from the URL alone (the code in the path).
Posts come from `GET /posts/summaries?user_id=` with the API excerpt, paginated like `/blog`; the published count is the response total. No visual change.
Legacy links (`/authors/:id`, `/authors/{name-slug}`) and a wrong name part redirect to the canonical path.

## Primary Actions

- review the public author identity
- read published blogs by that author
- return to the main blog index
- paginate through the public writing list

## Layout

- sticky author rail on desktop and stacked identity block on mobile
- one designed author panel on the left and one chronological archive list on the right
- the list should feel quiet and scan-first, with thin dividers and minimal metadata
- pagination belongs under the archive list, not under a generic card grid

## Hierarchy

- avatar
- author name
- optional subtitle
- optional bio
- article count and follower count (real `follower_count`; omitted when the backend sends none)
- Follow button (signed-in readers; a sign-in link for guests; none on your own page)
- archive list rows
- pagination

## Core Components

- `AuthorArchiveHero`
- `AuthorArchiveStoryListItem`
- `Pagination` (design system)

## Motion

- subtle fade and rise on entry
- ambient halo behind the rail only
- list hover motion should be subtle and non-disruptive

## Accessibility Notes

- avatar must have a strong initials fallback when no image exists
- empty and error states need explicit headings and next actions
- pagination should remain shareable via query params
- private profile fields must never appear on this route
- sticky rail must not overlap the navbar or first archive item

## Content Notes

- use `author`, `writing`, and `blogs`
- never show drafts or owner-management actions
- omit empty bio instead of adding filler copy
- the archive should read like a calm index, not a dashboard or marketing page
- the follower count is the backend's; there is no following count and no follower list
- the count shown after a follow or unfollow is the server's answer, not a cached profile value

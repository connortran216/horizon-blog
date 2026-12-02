# Reader

## Intent

Reader pages should optimize for immersion, clarity, and comfort.

They are the highest-sensitivity surfaces in the product.

## Covered Routes

- `/blog/:id`
- `/profile/:username/blog/:id`
- `/series/:slug`

## Primary Actions

- read the blog
- heart or share the blog without leaving the reader
- return to browsing or profile context
- follow an ordered Series without exposing draft or scheduled blogs
- see where an imported blog first appeared ("First published at {host}")

## Layout

- use a looser editorial shell rather than nested boxed cards
- keep title and metadata compact and clear
- keep the prose width stable and comfortable

## Hierarchy

- back/context action
- title
- optional subtitle
- a two-line byline: the portrait, then the author's name (the link to the archive; there is no separate "View archive") with a text-weight Follow beside it, and the published date underneath; "Updated" is added only when the edit was on a later day. Follow is the one action allowed in the opening metadata: it is about the author, not feedback on the article; reactions and share stay after the prose
- below the TOC rail (under 1400 px) everything after the prose - series context, feedback, the author block, discussion, related - keeps the prose measure and is centred with it; the author block's Follow is its own width, never the column's
- body
- optional series context with previous/next public blogs
- closing feedback with a compact interaction icon row
- author block (after feedback, before conversation): "Written by", portrait, author name as h2, bio, follower count, Follow, up to two other posts, and a "Write on Horizon" line; it degrades to the owner's name and portrait when the profile request fails and never shows an error over the article Identity is an `Avatar` (decorative) beside the linked h2 name rather than `AuthorIdentity`: its name link would repeat the heading and its flex markup cannot sit inside an h2 without changing its contract. When the profile fails the block keeps the owner's name and portrait and hides bio, count and posts.
- follow-up navigation if needed

## Core Components

- `BlogReaderFrame` (optional `authorAction` slot for Follow)
- feature-owned `FollowButton` sharing one follow state per author
- feature-owned `PostAuthorBlock` in the frame's `authorBlock` slot
- `MarkdownReader`
- feature-owned `ReaderInteractionBar` for public reader hearts and sharing
- optional shared back navigation
- `SeriesContextCard` and `SeriesPartList` for ordered Series

## Motion

- nearly static once the page is loaded
- restrained navigation accents may move subtly
- avoid decorative motion that distracts from reading

## Embeds in prose

- a valid `youtube` block renders a sandboxed, lazy-loaded player on `www.youtube-nocookie.com` (16:9, full width) with a "Watch on YouTube" text link under it
- a valid `link-card` block renders one link: optional https image (lazy, no referrer, max 200 px tall), title, description and site; the image sits above the text under 480 px and beside it from there
- readers never see the code toggle, the language label or Copy on an embed, and an invalid block renders nothing
- every render re-validates the block; nothing else becomes an iframe

## Reader Interactions

- post-content interaction controls must use a compact icon-row pattern, with unsupported future actions clearly muted instead of pretending to work
- anonymous readers use a first-party visitor ID that is never displayed
- failed analytics delivery must not block reading, sharing, or link navigation
- link tracking is delegated from the reader frame and must never call `preventDefault`
- active-time measurement must ignore hidden, unfocused, or idle tabs
- public Series UI shows no opened/completion state
- Series API failure must not block or replace the article reader

## Accessibility Notes

- prose contrast must stay strong in both color modes
- code blocks, tables, and blockquotes must remain readable on mobile
- links must be identifiable without hover
- an imported blog adds one line after the tags in the opening metadata: "First published at {host}" linking to the original with `rel="nofollow noopener noreferrer"` and `target="_blank"`; the host has no `www.`, an IDN stays in punycode, and nothing renders unless `original_url` is an absolute http(s) address without user info of at most 2048 characters
- the article declares its own language with `lang` (`en` or `vi`) so a screen reader switches voice for the post while the navigation stays English; a post with no language declares none

## Content Notes

- the page is about reading a blog, not browsing a system
- use `Series` and `Part X of Y`; never `learning path` or `collection`
- avoid redundant state labels on public reading surfaces
- the post author removing a reader's comment gets its own confirmation ("Remove this reader's comment?"
  naming the reader, replies stay in place, cannot be undone) and a Remove button named
  "Remove {Name}'s comment"; removing their own comment keeps the existing copy
- a one-line hint under the Discussion heading tells whoever manages the discussion they can remove comments on this post
- removal errors say what happened in the feedback surface: already removed (shown as the removed state),
  no longer here (the first page reloads and "Comments updated." is announced once it succeeds), not allowed, too many
  changes (with the wait), or try again; the comment count drops only when no tombstone remains

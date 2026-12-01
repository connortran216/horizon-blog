# Home

## Intent

The home page is the blog front door.

It should introduce Horizon as a personal blog, establish tone quickly, and move the reader toward real writing instead of marketing abstractions.

## Covered Routes

- `/`

## Primary Actions

- read featured writing
- browse more blogs
- write a blog when authenticated

## Layout

- the first screen is the synapse field itself, edge to edge, with the message on it
- the Signature below it is the real blog preview; the hero itself carries no post
- order below the hero: Signature, Browse by topic, Most read, Recent blogs, Series
- Browse by topic is a row of link chips, one per topic that has at least one blog (the count sits in
  each chip), in the backend's order, each leading to its topic page. It loads itself and renders
  nothing - no heading, no gap - while loading, on any failure (a 429 included), and when no topic
  has a blog; nothing else on the page waits for it. It enters with `Reveal` and `Stagger` and simply
  appears under reduced motion. It is not a navigation landmark.
- the latest list follows a signed-in reader's language order (reading preferences: Both languages,
  English first, Vietnamese first). The backend orders it and Home never re-sorts: when the answer
  echoes English or Vietnamese first, a labelled "More blogs" divider sits before the first blog in
  another language (top of Recent blogs, or between two grids when it falls inside), and when no blog
  is in the preferred language a one-line status notice above the Signature says so. Most read is
  never reordered. A failed latest request shows the error state with a retry.
- a signed-in reader sees the Latest / For you / Following tabs at the top of the writing run, above the Signature (`?feed=for-you|following`, Latest has no param; guests and the loading state see none, and a guest's `feed` is removed with replace). On For you or Following the Signature and the grid are filled from that feed (page 1, 10 blogs) in the same composition and with the same divider placement, under the eyebrow "Your feed" and the heading "More for you" or "More from writers you follow"; a personalised For you draws no divider. "See all blogs" leads to `/blog?feed=<tab>`. An unpersonalised For you shows the "Choose topics" notice above the Signature; Following with no follows or no new blogs replaces the Signature with an empty state and "Browse blogs". A 401 shows the same "Sign in again to see this list." prompt in place of the Signature, and the tabs and the Signature sit in one labelled `tabpanel`. Browse by topic, Most read and the Series shelf do not change
- every card says its language ("English" or "Vietnamese") in the metadata line after the reading
  time; a blog with no detected language shows nothing there
- Most read sits between the Signature and Recent blogs, is fed by the backend's most-read list, and
  is hidden entirely when it is absent: a `latest` answer, an empty list, a failed or malformed
  request, or one slower than 3 seconds leave no heading, no gap, no error and no retry. The
  3-second budget covers the whole request (headers and body together, from the moment it starts),
  not just time-to-headers. A late answer never makes it appear afterwards.
- Most read is inserted without reserved space; the resulting shift of the content below the
  Signature is accepted by design.
- Most read shows its blogs in the order the backend sent, with a position-only rank label
  ("No. 1"); a view count is never shown. A blog may repeat the Signature or a recent blog here, and
  these cards carry no cover view-transition name for that reason.
- place the compact Series shelf after Recent Blogs
- hide the entire Series shelf when the discovery request is empty or unavailable
- below the hero, blog previews should tighten into a cleaner reading rhythm

## Hierarchy

- product label
- concise headline
- short supporting paragraph
- primary CTA
- secondary CTA
- real featured/preview writing

## Core Components

- `HeroArchivePreview`
- `MostReadSection` (self-loading; reuses `StoryCard` with the `label` and `coverTransition` props)
- `SeriesShelf`
- `StoryCard`
- optional `StatChip` only when it adds real context

## Motion

Home speaks the _Dawn_ language (`MASTER.md` > Motion > Dawn):

- the hero is the first screen: a full-bleed `SynapseField` under a transparent header, the copy in
  the content frame on it; the field is faint around the copy and dissolves along its bottom edge
- scrolling fades the field away and reveals the runs below as they enter; "Latest writing ↓" is a
  real in-page link to them
- the field writes the copy: the eyebrow (`SignalTarget`) and each headline word (`Typeset`) appear
  as a signal lands on them, "curious readers." carries the drawn rule; the lede follows via `Stagger`, while the CTA
  row reveals on mount with `normal` duration and no headline-dependent delay
- the Signature cover carries the `PointerLight`
- ambient fallback-cover motion is allowed
- avoid feature-card stacks and novelty effects competing with content

## Accessibility Notes

- hero CTA contrast must hold in both color modes
- article cards must remain obviously clickable without hover
- large headline line breaks must stay readable on mobile

## Content Notes

- call the content `blogs` or `writing`
- call ordered groups `Series`; never `learning path` or `collection`
- do not sell the product like a notebook/archive platform
- avoid generic product-value blocks that repeat the same idea

- On small screens, keep the primary CTA above the fold at 320x640 with default text size; allow natural scrolling at enlarged text sizes.
- UI/UX polish preserves existing copy, headings, labels and sign-off verbatim unless the owner explicitly requests content edits.

## Discovery polish

- Home Signature uses a smaller existing title recipe and top alignment; the full title stays intact.
- Signature artwork links to the article, with the same cover transition as its title and action.
- Home cards show one topic below the title. Other PostCard consumers retain their normal topic layout.
- Home Series controls sit above the rail. Compact shelves retain overlay controls; native scroll, drag and keyboard behavior stay unchanged.
- The Series retry keeps its original label and wraps within the available width.

- Home Signature preserves complete cover artwork with `contain` in the existing 16:10 frame.
- Home Series cards retain author metadata, hide Updated dates, and use a quiet decorative spine.
- Home Series shows current position / total and a scroll progress line below the rail.

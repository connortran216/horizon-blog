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
- place the compact Series shelf after the unchanged hero and before Recent Blogs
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
  as a signal lands on them, "curious readers." carries the drawn rule, and the lede and calls to
  action follow a beat apart (`Stagger`)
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

## Signature and Series on Home

- Signature uses a compact title and fits the complete cover into the existing 16:10 frame.
- The cover, title, and reading action link to the same article.
- Series cards retain author metadata, hide update dates, and show a decorative spine.
- Home Series controls sit above the rail with a position counter. A progress line follows scrolling.

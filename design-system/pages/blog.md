# Blog

## Intent

The blog page is the main browsing surface for public writing.

It should feel like a clean index of blogs, with strong search and a clear path into deeper reading.

## Covered Routes

- `/blog`

## Primary Actions

- search blogs
- scan current blogs
- open a blog
- paginate confidently

## Layout

- one top hero shell with headline, short support copy, and search
- the hero should not repeat the same metadata in multiple places
- show the compact Series shelf before results only on the unfiltered first page
- hide the Series shelf during search, tag filters, later pages, empty data, or Series request failure
- the content list should feel tighter and more utilitarian than the home hero

## Hierarchy

- page label
- page headline
- one short supporting paragraph
- search
- compact state summary
- featured or leading blog
- standard blog cards
- pagination

## Core Components

- `BlogArchiveHero`
- `SeriesShelf`
- `FeaturedStory`
- `EditorialCard`
- `Pagination`
- `PaginationControls`

## Motion

- the title is typeset on the display face and written by a `SignalRoute` along the header rule;
  "technology." carries the drawn rule
- result cards reveal row by row, two ticks between neighbours, and draw their cover seam on hover
  or focus
- results run three to a row; a full page is the featured story plus nine cards
- no bouncing cards
- fallback cover motion may exist, but should remain ambient

## Accessibility Notes

- search must have a strong accessible name
- pagination states must be explicit
- cards need visible focus treatment in both modes

## Content Notes

- use `blog` and `blogs`, not `posts`
- use `Series` and `Part X of Y`; never `learning path` or `collection`
- public cards do not need `published` labels
- the page should feel like a blog index, not a generic archive tool

## Tag landing (`/tags/:tag`)

A tag's page reuses the archive list rather than adding a pattern.

- the header is the same Dawn header as the archive at the same volume: the eyebrow "Topic", the tag as
  the display heading (`#tag`), and a count line ("N blogs")
- the results are `BlogResultsList`: the featured story, the card grid and the pager, exactly as on
  `/blog`; the topic pages of E1 reuse it too
- an unknown or empty tag shows the standard empty state with a link back to `/blog`; the gateway
  answers 404 for it
- tags link to their page wherever a post shows them as tags (the post header, cards, Featured and
  Signature stories), through `Chip` with an `href`, which renders a real anchor; the "+N more"
  overflow chip stays a plain label
- the filter chips on `/blog` filter in place and stay buttons; they never become links

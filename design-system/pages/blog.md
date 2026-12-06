# Blog

## Intent

The blog page is the main browsing surface for public writing.

It should feel like a clean index of blogs, with strong search and a clear path into deeper reading.

## Covered Routes

- `/blog`

## Primary Actions

- search blogs
- narrow by topic and language, and sort by latest or most read
- scan current blogs
- open a blog
- paginate confidently

## Layout

- one top hero shell with headline, short support copy, and search
- a topic row sits between the hero and the filter bar: link chips to topic pages, one per topic that
  has at least one blog, labelled by the "Topics" eyebrow (no heading); it is navigation, not a filter,
  and it renders nothing while loading, on failure, or when no topic has a blog
- the results follow a signed-in reader's language order (set in the profile's reading preferences;
  guests always get newest first across every language):
  the backend merges both groups into one paginated list; the page draws a labelled "More blogs"
  divider before the first blog in another language, also at the top of a later page that starts
  there, and a one-line notice instead when page 1 has none in the preferred language; search
  results and any list under a language filter draw no divider
- a signed-in reader sees three tabs above the filters, "Latest", "For you" and "Following" (tablist "Choose a list", 44 px tabs, the row scrolls inside itself at 320 px); a guest and the session-loading state see none. The tab lives in the URL as `?feed=for-you` or `?feed=following`, Latest has no param, any other value (and a guest's) is removed with replace, and choosing a tab clears `page`. On For you and Following the filter toolbar and the Series shelf are not drawn (the feeds take no filters; `q`, `tags`, `topic`, `language`, `sort` leave the URL), the topic row stays, and the list is `BlogResultsList` under the eyebrow "Your feed" and the heading "For you" or "From writers you follow", paged 10 at a time. Feeds order by `created_at` and always send `language_priority`. The divider follows the E1 rules for Following and for an unpersonalised For you, and is not drawn for a personalised For you. An unpersonalised For you shows a status line "Choose topics you like and For you puts them first. Until then, this is the latest writing." with a "Choose topics" button that opens the reading preferences and refetches on save; Following says "No blogs from writers you follow yet." or "No new blogs from writers you follow yet.", each with "Browse blogs". A failure shows "We could not load this list." with Try again, tabs still usable; a 401 (session ended) keeps the tab and shows "Sign in again to see this list." with a "Sign in" link that carries the current path and query as `from`; a page past the end of a personal list says "No blogs on this page yet." with "Go to page 1". The tabs and the list sit in one `tabpanel` labelled by the selected tab; arrow keys replace the history entry, a click or Enter pushes it
- the filter bar is one row: the search field (`SearchField`, a pill with a search glyph and a clear
  button) and a "Filters" button. "Filters" opens a panel under the row holding "Sort blogs" ("Newest
  first", "Most read"), "Filter by topic" ("Any topic", then the topics that have blogs), "Filter by
  language" ("Any language", "English only", "Vietnamese only") and the tag chips; the button carries
  `aria-expanded` and the number of filters in force ("Filters · 2"), wears the field's own border while
  it is shut with nothing in force, and takes the accent once it is open or counting. Each choice is kept
  in the URL (`topic`, `language`, `sort`) and clears `page`. At 320 px the row wraps and the panel's
  selects stack. A topic that is not offered (hidden, empty or unknown) but valid stays selected under its
  name, or its slug when it has none
- an active topic, language or tag shows as an "Active filters" chip with a named remove button, and "Clear
  all filters" clears them with the search; the search text and the sort are not chips (the text is in the
  field, with its own clear button, and in the result count)
- a search or tag filter orders by relevance: in the panel the sort select is replaced by the sentence
  "Sorted by relevance"; the choice stays in the URL and is not sent
- the results heading is "Blogs worth reading next", "Filtered blogs" (topic or language only) or "Search
  results"; the eyebrow is "Latest blogs", "Most read" when the backend applied that sort, or "Best matches"
  during a keyword search. When Most read
  was asked for and the backend answered with latest, a status notice says "Most read isn't available right
  now, so the newest blogs come first."
- the hero should not repeat the same metadata in multiple places
- show the compact Series shelf before results only on the unfiltered first page with the default sort
- hide the Series shelf during search, tag, topic or language filters, Most read, later pages, empty data, or Series request failure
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
- `Pagination` (design system)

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
- tags are "tags" (the filter chips, their list, their filters); topics are "topics" (the row of links
  to topic pages and the topic pages); the two words are never swapped
- the reader's "Language order" (reading preferences) orders the lists ("English first"); the filter bar's "Language" filters
  them ("English only"). The two wordings are never swapped
- use `Series` and `Part X of Y`; never `learning path` or `collection`
- public cards do not need `published` labels
- the page should feel like a blog index, not a generic archive tool

- the language label ("English" or "Vietnamese") sits in a card's metadata line after the reading time;
  the card title and excerpt carry `lang` when the language is known, nothing for an unknown one

## Tag landing (`/tags/:tag`)

A tag's page reuses the archive list rather than adding a pattern.

- the header is the same Dawn header as the archive at the same volume: the eyebrow "Tag", the tag as
  the display heading (`#tag`), and a count line ("N blogs")
- the results are `BlogResultsList`: the featured story, the card grid and the pager, exactly as on
  `/blog`; the topic page reuses it too
- an unknown or empty tag shows the standard empty state with a link back to `/blog`; the gateway
  answers 404 for it
- tags link to their page wherever a post shows them as tags (the post header, cards, Featured and
  Signature stories), through `Chip` with an `href`, which renders a real anchor; the "+N more"
  overflow chip stays a plain label
- the filter chips on `/blog` filter in place and stay buttons; they never become links

## Topic landing (`/topics/:topic`)

A topic's page is the tag page's sibling: the same list, a richer header.

- the header is the Dawn header at the same volume: the eyebrow "Topic", the topic name as the display
  heading, its description as prose, and a count line ("N blogs")
- "Who writes here" lists up to five top authors, each linking to their author page, with
  "N blogs in {topic}"; the section is absent when there are none
- the results are `BlogResultsList` ("Latest blogs", "Blogs in {topic}"), with the topic kicker left off
  every card because they all share it; the page size is 10
- an unknown or malformed topic shows "We couldn't find that topic" with a link to `/blog`; a visible
  topic with no blogs shows the empty state; a page past the end keeps the count and the pager
- a hidden topic renders like any other for a reader who has its address; the gateway serves it
  `noindex` and it is never in the sitemap or any topic list
- a post shows its topic as a kicker link above the title (cards, Featured and Signature stories, the
  reader header), separate from the tag chips; a post with no topic shows no kicker

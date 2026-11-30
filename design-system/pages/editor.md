# Editor

## Intent

The editor should feel focused, reliable, and confidence-building.

The writing surface is more important than the tooling around it.

## Covered Routes

- `/blog-editor`
- `/blog-editor/publish`
- `/blog-editor/import`

## Primary Actions

- draft a blog
- edit a blog
- save confidently
- publish when ready
- choose immediate or scheduled publication while reviewing the landing-page card
- assign a blog to zero or one owned series
- create, edit, remove, and reorder owned learning paths
- embed a link from the slash menu ("Embed a link"): a YouTube address becomes a player, any other http(s) address becomes a preview card, and a failed or unavailable preview always offers the plain link

## Layout

- wide, focused authoring shell
- metadata and save state near the top
- the editor workspace remains visually dominant

## Hierarchy

- title and metadata
- save state and controls
- editor surface
- publish and preview affordances
- publishing route uses a two-area desktop layout: settings on the left and a non-interactive landing-card preview on the right
- publishing areas stack settings-first on smaller screens
- the publish panel starts with a Cover image field: a radio set of the post's own images (thumbnails with a visible "Image n" label and the image title when there is one) after "First image (default)"; a choice is saved at once, the set is disabled while it saves, a failure restores the previous choice, and status goes to a mounted polite region; with no image the field is replaced by a one-line hint, and images linked from other sites are named as not eligible
- the cover is for cards, the publish preview and the shared image; the reading page still opens with the first image of the body
- under the publish panel (for a draft only: accepting saves the draft, which would unpublish a live post) a Suggestions section offers tags and a one-sentence description from an AI service; it is opt-in, a plain-text note beside the button names exactly what is sent and to whom, and nothing is requested on load, focus, typing or publish
- suggestions are model output and render as text only; tags already on Horizon and new tags are separate labelled lists ("New" is a word, not a colour); Add turns into Undo on the same button, each accept saves the draft once, and the description goes in as a syntax-free first paragraph after a lifted cover and its caption
- when the feature is switched off (503) the section is one plain line with no button, alert or toast
- series management uses a single-column form and explicit up/down controls that remain usable without drag-and-drop

## Core Components

- `EditorWorkspace`
- `EditorMetaBar`
- `EditorTagField`
- `ActiveScheduleNotice`
- `CrepeEditor`
- `CrepePreview`
- `SeriesManager`

## Motion

- almost none inside the writing area
- save/publish feedback should be calm and reliable
- do not add decorative motion near the text cursor or editing flow

## Accessibility Notes

- keyboard navigation across metadata and editor controls must work
- editor actions need visible focus and clear labels
- ordering controls need unique accessible names and disabled boundary states
- code blocks and selection states must remain legible in both color modes

## Scheduled Publication Context

- an active schedule remains visible while the owner edits the blog
- the notice states that content changes do not remove the schedule
- Manage schedule opens the existing publish review with the active time prefilled
- explicit `mode=schedule` opens rescheduling; explicit `mode=now` keeps Publish now selected
- when an active schedule exists, Publish now warns that the old schedule will be canceled
- schedule confirmations include the browser's current timezone

## Import

- `/blog-editor/import` (`content:manage:own`) brings in an article published elsewhere, as a draft: two
  tabs (From a link, From a Markdown file), the optional "where it was first published" address on the file
  tab, and a required "I wrote this article and may republish it here." checkbox
- "Import a post" is offered on a new draft only (`/blog-editor` without `id`) and in the profile header
  beside "Write a blog"
- client checks mirror the server (http/https address, no user info, default ports, 2048 characters; a
  `.md`/`.markdown`/`.txt` file of 1 MB at most) and show a field error before any request; the server stays
  the authority and its sentence is shown for 400, 413, 415 and 422
- Import stays focusable (`aria-disabled` only when true); while waiting the inputs lock, the stage copy
  changes at 5 s and 20 s in one polite status region, and focus moves to "Stop waiting", which only stops
  waiting (the draft may still appear under Drafts); an import is never retried
- 429 and 503 wait out `Retry-After` from every entry point (button, Enter), with a countdown sentence
- on success the editor opens the saved draft with a one-time "Imported as a draft from {host or file}"
  notice; skipped images are listed (up to 20) as text with a reason sentence; Dismiss is local state

## After Publishing

- Publish now lands on `/blog-editor/published?id=`, a reloadable, private screen: "Your blog is live",
  the absolute link as wrapping text, `ShareAction`, a "Preview when shared" card built from the same
  fields the gateway uses for `og:` tags (cover, site host, title, 180-character excerpt), and the next
  actions: View your blog, See how it does (only with `analytics:read:own`), Write another blog, Back to
  your profile
- the preview says it is approximate: each network draws its own card
- the heading takes focus on arrival; one `Reveal` under the motion policy, no confetti
- a draft id goes back to the publish page; a failed load or a bad id goes to the profile
- scheduling still returns to the profile with the existing toast

## Content Notes

- editor labels should say `blog`, not `post`
- draft state matters here and may be explicit
- deleting a series must clearly state that its blogs remain
- the Embed a link dialog (`EmbedLinkDialog`) uses a Chakra `Modal` with design-system `Field`, `Input` and `Button`; results are announced in a mounted polite status region, the card preview is the same DOM element the reader renders, and the code-block preview controls read "Preview" and "Show code" / "Show preview" for every language
- an invalid `youtube` or `link-card` block shows a text-only explanation while writing

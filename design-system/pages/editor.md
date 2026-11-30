# Editor

## Intent

The editor should feel focused, reliable, and confidence-building.

The writing surface is more important than the tooling around it.

## Covered Routes

- `/blog-editor`
- `/blog-editor/publish`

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

## Content Notes

- editor labels should say `blog`, not `post`
- draft state matters here and may be explicit
- deleting a series must clearly state that its blogs remain
- the Embed a link dialog (`EmbedLinkDialog`) uses a Chakra `Modal` with design-system `Field`, `Input` and `Button`; results are announced in a mounted polite status region, the card preview is the same DOM element the reader renders, and the code-block preview controls read "Preview" and "Show code" / "Show preview" for every language
- an invalid `youtube` or `link-card` block shows a text-only explanation while writing

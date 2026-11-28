# Write

## Intent

The Write page is a public, calm invitation to start writing on Horizon. It explains why to write here and leads to sign-up. It is not a pricing, feature-comparison, or sales page.

## Covered Routes

- `/write`

## Primary Actions

- signed out: `Create an account` (primary, `/register`) and `Sign in` (secondary, `/login`); both carry `{ from: '/blog-editor' }` so the writer lands in the editor afterwards
- signed in: `Start writing` (primary, `/blog-editor`)

## Layout

- one column inside `ContentContainer`: hero, three sections, one closing line
- narrow viewports: the same single column; the action row wraps
- no cards; the sections hang off one `SignalLine`

## Hierarchy

1. `Write on Horizon` eyebrow and one expressive `h1`
2. one lede sentence pair and the action row
3. three `h2` sections in fixed order: writing and series, analytics, the Writer MCP (no link until the connect page exists)
4. a divider and one `metadata` line stating that Horizon asks AI training crawlers not to collect blogs; it is a request signal, not a technical guarantee

## Core Components

- `ContentContainer`, `Section`, `Stack`
- `Eyebrow`, `Heading`, `Typeset`, `Text`, `Divider`
- `ActionLink`
- `SignalRoute`, `SignalLine`, `SignalTarget`, `Reveal`

All copy lives in `src/features/write/write.copy.ts`.

## Motion

- the title is typeset; each section is revealed as the line passes its heading
- every word and action is present from the first frame; respect reduced-motion preferences

## Accessibility Notes

- one `h1`, three `h2` sections, decorative icons are `aria-hidden`
- every action follows the 44px touch-target and visible-focus contracts

## Content Notes

- say `blog` and `writing`, never `post`
- the AI-training line depends on the Cloudflare-managed robots.txt; remove it if that setting goes away

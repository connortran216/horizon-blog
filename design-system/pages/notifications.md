# Notifications

## Intent

A signed-in reader sees how many things need attention on a bell in the header and reads them on one quiet page. It is an account surface, not a reading surface: no cards, no feed chrome, one sentence per item.

## Covered routes

- `/notifications`, behind sign-in only. Private in the SEO gateway.

## Primary actions

- Open an item: its sentence is the one link; opening an unread item marks it read.
- Mark all as read, Show older, Try again.

## Layout

- `ContentContainer` > `Section` > header (eyebrow "Your account", h1 "Notifications", one lead line, Mark all as read) then the list.
- Each row: up to three overlapping avatars, the sentence, the relative time, and an unread dot with hidden "Unread". No control sits inside the link.
- The bell is a 44 px icon link in the header from `sm`; below `sm` the menu button carries a dot and the mobile menu lists Notifications first.

## Hierarchy

Unread items are semibold with a dot; read items are regular weight and carry no dot. Colour is never the only signal (hidden "Unread" text, weight).

## Core components

`IconButton` (as a router link), `Avatar`, `ActionLink`, `Text`, `Button`, `EmptyState`, `ErrorState`, `RetryAction`, `PageLoading`, `InlineLoading`, `Eyebrow`, `Heading`, Chakra `VisuallyHidden`.

## Motion

Dawn only: `Reveal` as items scroll in and a `StateHandoff` trace when the last unread item turns read. Both follow the motion policy; reduced motion shows the content without travel.

## Accessibility notes

- The bell is a link named "Notifications" or "Notifications, {n} unread" ("more than 99" at 100); the badge text is hidden from assistive technology. A polite region is mounted with the bell and speaks "You have {n} unread notifications." only when a poll raises the count.
- A status region on the page is always mounted and says "Marked {n} as read".
- Show older moves focus to the first newly loaded item.
- 429 on the list: "Too many requests. Try again in {n} seconds." and Try again stays off for that time.

## Content notes

Interface copy is English. Sentences: "{A} published {title}", "{A} commented on {title}", "{A} replied to your comment on {title}", "{A} followed you"; with others "{A} and {n} others" ("and 1 other"); a post that is gone ends "a blog that is no longer available". Empty: "When writers you follow publish, or someone replies to you, it shows up here." Older than 90 days are removed.

# Spec: E1-FE-04 — Language priority selector, divider and language label

## Metadata
- Epic / Bundle: E1 / B1-FE-3 `language-and-filters` (wave 3), together with E1-FE-05; this ticket first
- Type: brownfield
- Base: `epic-horizon-e1` after B1-FE-2 (E1-FE-02, E1-FE-03) is merged
- Generated: 2026-11-29
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E1-BE-06 (`language_priority` on `/posts/summaries`, `/posts`, `/search/posts`, `/posts/{id}/related`; echoed `language_priority`), E1-BE-02 (post `language`)

## Goal
A reader chooses which language comes first: both (default), English, or Vietnamese. The choice lives in the browser, is sent to the API as `language_priority`, and the backend orders the lists. Where a list is grouped, a labelled divider shows where the preferred language ends. Every post card says which language the post is in, when that is known.

## Decisions
- Preference: `'both' | 'en' | 'vi'`, default `both`, stored in `localStorage` under `horizon_blog_language_priority` (naming as `src/features/reader-interactions/reader-identity.storage.ts:1`). Every read and write is wrapped in `try/catch`; a missing, invalid or unreadable value is `both`; a failed write keeps the choice for the session in memory. Other tabs follow through the `storage` event. No account sync (E2).
- A `LanguagePriorityProvider` beside `AuthProvider` (`src/App.tsx:21-28`) exposes `{ priority, setPriority }`. Guests and signed-in readers get exactly the same behaviour.
- Selector, `sm` and up: a menu button in the header's right group, before the theme toggle (`src/app/layouts/Navbar.tsx:321-323`), built on Chakra `Menu` with a radio `MenuOptionGroup`, the same choice `UserMenu` documents for menus (`src/app/layouts/UserMenu.tsx:1-13`). Icon only at `sm`, icon and short label from `lg`.
- Selector, below `sm`: inside the mobile menu as a labelled radio group under the site links (`Navbar.tsx:372-381`). The 320 px header has no room for another 44 px control: the B-1/B-2 fixes already trimmed it to fit "Sign in" (`Navbar.tsx:232-248`, `src/app/layouts/shell.test.tsx:166-202`).
- Where the preference is sent (only when it is `en` or `vi`, so default requests stay byte-identical to today):
  - Home latest list (it moves from `getPublishedPosts`, which returns an array, `worktrees/b0-fe-4/src/features/home/pages/HomePage.tsx:94`, to a summaries page so the echo can be read; side effect: a failed request now shows Home's existing error state with a retry instead of the empty state, because the old method swallowed failures, `src/core/services/blog.service.ts:123-132`);
  - `/blog` through both paths of `getPublishedArchivePosts` (`src/core/services/blog.service.ts:134-152`);
  - `/tags/:tag` (`src/features/tags/useTagArchive.ts:67`) and `/topics/:topic` (E1-FE-02);
  - related posts (`src/features/blog/pages/BlogDetailPage.tsx:114`), a boost with no divider.
  - Not sent: "Most read" (`/posts/trending` takes no priority, E1-BE-06 per-endpoint table), the author archive (an author's own list stays newest first), owner and profile lists.
- The frontend never re-sorts. The divider is drawn from the response's echoed `language_priority`, never from what was asked.
- Divider rule, one pure function used by `BlogResultsList` and Home:
  - none when the list is not grouped: search results (`/search/posts` boosts within equal relevance, it does not group, E1-BE-06 D9), any list with a `language` filter (E1-FE-05), or an echo that is `both` or absent;
  - otherwise find the first post whose `language` differs from the echo (`null` counts as different, E1-BE-06 D2);
  - none found: no divider;
  - found at index 0 on page 1: no divider, a one-line notice above the list that there are no blogs in that language yet;
  - found anywhere else (including index 0 on a later page): a labelled divider immediately before that post.
- Divider placement in the grid layouts: before the featured story (index 0, later pages), between the featured story and the grid (index 1), or between two grids that split the remaining cards (index 2+), full width, using the design system's labelled `Divider` (`src/design-system/components/surface/Divider.tsx:6-25`). Home follows the same rule with the Signature as index 0 and the "Keep reading" grid as the rest.
- A change of preference refetches the visible list; lists with a `?page` go back to page 1, because the order changed.
- Language label: `PostMetadataContent` gains `language`; the metadata line shows "English" or "Vietnamese" after the reading time and before the Series (`src/design-system/patterns/posts/content.logic.ts:286-344`). `null` shows nothing. It appears on every surface that uses `PostMetadata` (cards, Featured, Signature, rows). The same cards put `lang` on the title and excerpt when the language is known, so a screen reader reads a Vietnamese title with a Vietnamese voice inside the English interface (E1-FE-06 does the same for the reader page).
- The SEO gateway ignores the preference: crawlers always get the default order.

## Constraints
- No backend change. Uses `language_priority` and its echo from E1-BE-06 and `language` from E1-BE-02 (mapped by E1-FE-02).
- Release: B1-FE-3 may reach production only after B1-BE-4 (E1-BE-06) is deployed. An older backend ignores the parameter and sends no echo, so the app shows no divider and today's order: safe, but the feature would look broken.
- Design system: `Divider`, `Radio`, `Field`, `Text`, `Eyebrow`; Chakra `Menu` in the app shell as `UserMenu` already does. New shell and feature files get ledger rows; design-system changes (metadata item) get gallery states.
- Interface copy in English.

## Non-Goals
- Storing the preference on the account, onboarding (E2).
- Filtering by language (E1-FE-05) and the RSS language feeds (E1-FE-06).
- Translating the interface.

## States
| State | Behaviour |
|---|---|
| First visit, storage empty | `both`; no divider; labels shown |
| Storage blocked or throws | `both`; choice kept in memory for the session |
| Stored value invalid | treated as `both` and overwritten on the next choice |
| Preference `en`/`vi`, grouped list, both languages present | Divider before the first other-language or undetected post |
| No post in the preferred language (page 1) | Notice above the list, no divider |
| Later page that starts with other languages | Divider at the top of the page |
| All posts on the page in the preferred language | No divider |
| Search results or a `language` filter | No divider (order still boosted by the backend) |
| Echo missing (older backend) | No divider |
| Post with `language: null` | No label; ordered with the other group by the backend |
| Loading / error / empty | Unchanged list states; divider only on results |
| Preference changed in another tab | This tab follows and refetches |

## Proposed Copy
- Control name: "Language order"
- Options: "Both languages" (default), "English first", "Vietnamese first"
- Trigger accessible name: "Language order: {current option}"; short visible label from `lg`: "Both", "English first", "Vietnamese first"
- Mobile menu group legend: "Language order"; hint: "Your choice is saved in this browser."
- Divider label: "More blogs"; line under it: "English blogs come first. The rest follow." / "Vietnamese blogs come first. The rest follow."
- Notice when none in the preferred language: "No blogs in English yet, so every language is shown." / "No blogs in Vietnamese yet, so every language is shown."
- Card label: "English" / "Vietnamese"; spoken with the prefix "Language:" (`srPrefix`, `content.logic.ts:274-275`)

## Accessibility and Responsive
- Menu: `MenuButton` with the accessible name above, `menuitemradio` items with `aria-checked`, arrow keys and typeahead from Chakra; Escape closes and returns focus to the trigger; 44 px target as `UserMenu.tsx:38-48`.
- Mobile: a real radio group (`Field control="group"` + Chakra `RadioGroup`, as `src/design-system/components/forms/Radio.tsx:23-24` describes), each radio 44 px.
- The divider is a labelled `separator` (`Divider` with `label`), not a heading; the notice is plain text, announced once with `role="status"`.
- Changing the preference does not move focus; the refreshed list keeps the reader where they are.
- A human checks by eye: header at 320 (selector absent from the bar, present in the menu), 640, 768, 1024, 1440 px; divider placement at index 0, 1 and inside the grid in light and dark; reduced motion (the divider uses no motion beyond the list's existing reveal); card metadata line wrapping with the label at 320 px.

## Acceptance Criteria
- [ ] AC1 — The selector offers Both, English first, Vietnamese first in the header from `sm` and in the mobile menu below `sm`; the choice persists across reloads in the same browser and defaults to Both, also when storage is unavailable.
- [ ] AC2 — `language_priority` is sent only when the choice is English or Vietnamese, on Home, `/blog` (both paths), tag pages, topic pages and related posts; never on Most read or the author archive.
- [ ] AC3 — The divider follows the rule above exactly (echo-driven; none for search, a language filter, `both` or no echo; notice at index 0 of page 1; divider elsewhere), on `/blog`, tag and topic pages and Home.
- [ ] AC4 — Changing the preference refetches the visible list and returns paged lists to page 1; another open tab follows.
- [ ] AC5 — Cards show "English" or "Vietnamese" for posts with a language and nothing for `null`; their title and excerpt carry `lang` when the language is known and none for `null`.
- [ ] AC6 — Keyboard, screen-reader names, 320-1440 px, light and dark, reduced motion (owner by eye).
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

# Spec: E2-FE-01 — Onboarding after first sign-in, reading preferences, account sync of language order and theme

## Metadata
- Epic / Bundle: E2 / B2-FE-1 `onboarding` (wave 1, alone)
- Type: brownfield
- Base: `epic-horizon-e2` @ `4801343` (E0 + E1 merged)
- Generated: 2026-11-30
- Interview: waived by owner; decisions are Claude's recommendations.
- Ambiguity: not scored
- Status: pending approval
- Backend contract: E2-BE-01 (`GET`/`PATCH /users/me`: `preferred_language`, `theme`, `onboarded_at`, `topics_of_interest`; `topic_slugs` max 10, `complete_onboarding: true`), E1-BE-04 (`GET /topics`)

## Goal
A signed-in reader whose account has `onboarded_at: null` sees a short, skippable three-step dialog once, on top of whatever page they opened: (1) name, avatar, bio; (2) topics of interest and language order; (3) theme. Finishing or skipping records it on the account. The same choices are editable later from the profile. The language order and theme the app already keeps in the browser follow the account while signed in, without ever overwriting a guest's own choice with an account default the person never made.

## Decisions
- **Where onboarding appears: a dialog, not a route.** Chakra `Modal`, the shell every dialog in the app already uses (`src/features/profile/components/EditProfileModal.tsx:1-11`), opened over the current page by an `OnboardingGate` mounted inside the router (`src/App.tsx:24-29`). Deep links keep working (the page under the dialog is the one asked for), reading is never blocked (one click or Escape closes it), and there is no new URL for the SEO gateway to keep private.
- **When it opens:** the signed-in user's profile has `onboarded_at === null` (existing users too), auth `status` is `authenticated`, the page is not one of the excluded paths (`/login`, `/login/callback`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/oauth/authorize`, `/blog-editor`, `/blog-editor/publish`), and it has not been dismissed in this page session. It opens on the first allowed page after sign-in or session restore. A profile without the key (`undefined`, an older backend) never opens it.
- **Closing = skipping.** "Skip for now", the close button and Escape all send `PATCH /users/me {"complete_onboarding": true, ...}` (see the sync table for the extra key). It shows once (E2-BE-01 D7). If that PATCH fails, the dialog stays closed for the rest of the page session and reopens on the next load; no error is shown over the page the reader came for.
- **Per-step saves.** "Continue" on a step PATCHes that step's changed fields only (the existing changed-field rule, `src/core/services/profile.service.ts:111-132`), so a reader who closes on step 3 keeps steps 1-2. "Skip this step" moves on without saving the step. "Finish" on step 3 sends `theme` and `complete_onboarding: true` together, plus the browser's `preferred_language` when step 2 was skipped and it is not `both`. A failed save keeps the reader on the step with the error; nothing advances.
- **Step 1, profile:** `AvatarEditor` (`src/design-system/patterns/account/AvatarEditor.tsx:115-125`) uploading through the existing `uploadAvatar` (JPEG/PNG, 5 MB, `src/core/types/profile.types.ts:39-40`); Name (required, at least 3 characters as the backend binds); Bio (up to 500 characters). Google SSO accounts arrive with name and avatar filled; they are shown, not re-asked.
- **Step 2, topics and language:** every visible topic from `getBlogService().getPublicTopics()` (`src/core/services/blog.service.ts:306`), **not** `usePublicTopics`, which drops topics without posts and swallows errors (`src/features/topics/usePublicTopics.ts:34-41`). Checkboxes, any number (the backend cap of 10 equals the topic count; the client also refuses more than 10). Language order: the three existing options (`src/core/utils/language-priority.ts:8,26-30`), default = the browser's current value.
- **Step 3, theme:** Light / Dark radios, default = the current Chakra colour mode; choosing previews it at once (`setColorMode`).
- **Edit later:** a "Reading preferences" button on the owner's profile header (beside "Edit profile", `src/features/profile/components/ProfileHeaderCard.tsx:150-161`) opens a `ReadingPreferencesDialog` with steps 2 and 3 as one form. Name, bio and avatar stay where they are (`EditProfileModal`, avatar slot). The dialog is exported so E2-FE-06's empty state can open it in place.
- **Account sync, one provider:** `AccountPreferencesProvider` inside `LanguagePriorityProvider` (`src/App.tsx:22-23`) applies account values once per sign-in, on the first profile-backed user for that id (the first time `onboardedAt` is not `undefined`): password login and registration first dispatch the auth-service user, which has no profile fields (`src/context/AuthContext.tsx:148-150,168-169`, `src/core/services/auth.service.ts:27-34`), and the profile follows; session restore is profile-first (`AuthContext.tsx:117-143`). Never again on a later `refreshUserProfile`, and exposes `chooseLanguageOrder(value)` and `chooseTheme(mode)` that write the browser preference and, when signed in, `PATCH /users/me`. The header language menu, the mobile radios and the header `ThemeToggle` (which already accepts `onModeChange`, `src/design-system/components/navigation/ThemeToggle.tsx:38-44`) call these instead of writing the browser alone.
- **Sync rules** (binding decisions, made exact):

| Situation | Language order (browser) | Theme (Chakra colour mode) | Sent to the account |
|---|---|---|---|
| Sign-in, `onboarded_at` set | becomes account `preferred_language` | becomes account `theme` when not null; null keeps the browser's mode | nothing |
| Sign-in, `onboarded_at` null | unchanged (account `both` is the column default, not a choice, E2-BE-01 D1) | unchanged | nothing; onboarding opens with the browser values as defaults |
| Onboarding finished | already the chosen value | already the chosen value | step 2 `preferred_language`, `topic_slugs`; step 3 `theme` + flag |
| Onboarding finished after "Skip this step" on step 2 | unchanged | already the chosen value | step 3 `theme` + flag, plus `preferred_language` when the browser value is not `both` (step 2 did not save it) |
| Onboarding skipped | unchanged | unchanged | `complete_onboarding: true` plus `preferred_language` when the browser value is not `both`; theme never (null = not chosen) |
| Signed-in reader changes language or theme in the header or profile | updated at once | updated at once | that one field |
| That PATCH fails (network, 5xx, 429) | keeps the new value | keeps the new value | nothing more; a non-blocking toast says it is saved in this browser only; the next sign-in restores the account value |
| PATCH answers 401 | keeps the new value | keeps the new value | nothing; the session flow signs out as today |
| Another tab changes language (`storage` event, `src/context/LanguagePriorityContext.tsx:39-51`) | follows | not synced (unchanged behaviour) | nothing (the tab that made the change sent it) |
| Guest changes language or theme | updated | updated | nothing |
| Sign-out | keeps the last values | keeps the last values | nothing |
| Another account signs in on this browser | that account's values (rows above) | idem | nothing |

- Never sent: `''` for theme or language, `theme: null`, a `preferred_language` outside `both/en/vi`, a `theme` outside `light/dark`.
- The `User` (`src/core/types/common.types.ts:15-24`) and `UserProfile` (`src/core/types/profile.types.ts:21-30`) gain `preferredLanguage`, `theme`, `onboardedAt`, `topicsOfInterest`; the repository maps them defensively (unknown values become `both` / `null`; a missing `onboarded_at` stays `undefined`).

## Constraints
- No backend change. Uses E2-BE-01's contract exactly; `topic_slugs` replacement semantics (`[]` clears).
- Release: B2-FE-1 reaches production only after B2-BE-1 (E2-BE-01, migration 000025) is deployed. Against an older backend the gate never opens (no `onboarded_at` key) and sync PATCHes would be ignored fields.
- Design system: `Field`, `Input`, `Textarea`, `Checkbox`, `Radio`, `Button`, `ActionLink`, `Text`, `Heading`, `Eyebrow`, `ErrorState`, `RetryAction`, `AvatarEditor`, Chakra `Modal`; Dawn motion only through `Reveal`/`StateHandoff` and the motion policy. Every new file gets a ledger row; no new dependency.
- Interface copy in English.
- `App.tsx`, `Navbar.tsx`, `LanguagePriorityMenu.tsx`, `LanguagePriorityRadios.tsx` and the profile types/repository/service are shared with later E2 FE tickets (see the plan's Risks).

## Non-Goals
- Resetting the theme to "not chosen" (E2-BE-01 Open Question 2), measuring step completion, showing interests publicly, the For you feed itself (E2-FE-06), a separate onboarding route.

## States
| State | Behaviour |
|---|---|
| Guest | No gate; browser preferences only |
| Auth loading | Gate waits; no dialog, no sync |
| Signed in, `onboarded_at` set | No dialog; account values applied once |
| Signed in, `onboarded_at` null, allowed page | Dialog opens at step 1, focus on its heading |
| Signed in, excluded page (auth pages, editor) | Dialog waits for the next allowed page |
| Topics loading (step 2) | Skeleton rows; Continue disabled for the topic part only |
| Topics failed | Inline error with Try again; language order and "Skip this step" still work |
| Save in flight | Button busy with its loading label; other controls disabled |
| Save 400 name/bio | Field error under the field, focus moves to it |
| Save 400 hidden topic | Message, topics re-fetched, missing ones unchecked |
| Save 429 / 5xx / offline | Error above the buttons with Try again; stays on the step |
| Save 401 | Dialog closes; the session flow handles sign-out |
| Skip PATCH fails | Dialog closed for this page session; reopens next load |
| Avatar upload fails | `AvatarEditor` error state as on the profile |
| Header change PATCH fails | Toast "Saved in this browser only" |

## Proposed Copy
- Dialog title per step: "Welcome to Horizon" (step 1), "What do you like to read?" (step 2), "Pick a look" (step 3); step counter "Step 1 of 3".
- Step 1 lead: "This is how readers will see you. You can change it any time." Fields: "Name" (hint "At least 3 characters."), "Bio" (hint "A sentence or two, up to 500 characters."), avatar caption "Profile image".
- Step 2 lead: "Choose topics and For you puts them first. Nothing is hidden." Group legend "Topics"; language group legend "Language order" with the existing options "Both languages", "English first", "Vietnamese first".
- Step 3 lead: "You can switch any time from the header." Options "Light", "Dark".
- Buttons: "Continue", "Skip this step", "Back", "Finish", "Skip for now"; close button name "Skip onboarding".
- Errors: "Your name needs at least 3 characters." / "Your bio can be up to 500 characters." / "One of these topics is no longer available. We refreshed the list." / "We couldn't save this step. Check your connection and try again." / "Too many changes at once. Try again in a moment." / topics load: "Topics couldn't load." + "Try again".
- Toast after a failed header change: title "Saved in this browser only", description "We couldn't save it to your account. It will be used here until you sign in again."
- Profile: button "Reading preferences"; dialog title "Reading preferences"; save "Save preferences"; success toast "Preferences saved".

## Accessibility and Responsive
- Chakra `Modal`: `aria-modal`, focus trap, Escape (= skip), focus returns to the element that had it before opening (or `main` when none). Each step change moves focus to the step heading and a mounted `role="status"` region announces "Step 2 of 3".
- Topics and language are real groups (`Field control="group"`); checkboxes and radios are 44 px targets; Enter on the last field submits the step.
- Theme preview changes colours instantly; no animation beyond `Reveal` on step change, which is off under reduced motion (`useMotionPolicy`).
- Dialog full-screen below `sm` (`size={{ base: 'full', sm: 'lg' }}`), scrollable body, sticky buttons.
- A human checks by eye: 320, 681, 768, 1001, 1440 px in light and dark; step 2 with 10 topics at 320 px; reduced motion; keyboard-only run through all three steps and the skip path; VoiceOver hears the step announcement once.

## Acceptance Criteria
- [ ] AC1 — The dialog opens once for a signed-in account with `onboarded_at: null` on the first allowed page (never on excluded paths, never for a guest, never when the key is absent) and not again after finish or skip.
- [ ] AC2 — Steps: Continue saves only the step's changed fields; Skip this step saves nothing; Finish sends `theme` + `complete_onboarding: true` (+ `preferred_language` when step 2 was skipped and the browser value is not `both`); skip/close/Escape sends `complete_onboarding: true` (+ `preferred_language` when the browser value is not `both`); no request ever carries `''`, `null` theme or an out-of-set value.
- [ ] AC3 — Step 2 lists every visible topic (with no posts too), caps at 10, handles load failure with Try again and a 400 hidden-topic answer by refreshing the list.
- [ ] AC4 — Sync table holds: account values applied once per sign-in when onboarded; untouched when not onboarded; header/profile changes PATCH one field when signed in and none for guests; a failed PATCH keeps the browser value and shows the toast; storage events never PATCH.
- [ ] AC5 — Profile "Reading preferences" edits topics, language order and theme with the same rules.
- [ ] AC6 — Focus, announcements, keyboard, 44 px, 320-1440 px, light/dark, reduced motion (owner by eye).
- [ ] AC7 — `yarn test`, `yarn test scripts/seo`, `yarn tsc --noEmit`, `yarn lint`, `yarn format`, `yarn coverage:design-system`, `yarn build` pass.

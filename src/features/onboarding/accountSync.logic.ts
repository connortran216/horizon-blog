/**
 * The account sync rules as pure functions (E2-FE-01).
 *
 * The browser keeps the language order and the colour mode; the account keeps them too once the
 * reader has onboarded. These functions decide what moves where, so the provider and the dialog
 * only wire them up and the table in the spec is tested without a DOM.
 */

import type { LanguagePriority } from '../../core/utils/language-priority'
import { AuthStatus } from '../../core/types/auth.types'

export type AccountTheme = 'light' | 'dark'

/** Pages where the dialog waits: sign-in flows and the editor, where a modal would be in the way. */
export const ONBOARDING_EXCLUDED_PATHS: readonly string[] = [
  '/login',
  '/login/callback',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/oauth/authorize',
  '/blog-editor',
  '/blog-editor/publish',
]

export interface SignInValuesInput {
  onboardedAt: string | null | undefined
  accountLanguage: LanguagePriority | undefined
  accountTheme: AccountTheme | null | undefined
}

/**
 * What the browser takes from the account on sign-in. Before onboarding the account's `both` is the
 * column default, not a choice, so nothing is applied. A null theme keeps the browser's mode.
 */
export const valuesToApplyOnSignIn = ({
  onboardedAt,
  accountLanguage,
  accountTheme,
}: SignInValuesInput): { language?: LanguagePriority; theme?: AccountTheme } => {
  if (typeof onboardedAt !== 'string') return {}

  const values: { language?: LanguagePriority; theme?: AccountTheme } = {}
  if (accountLanguage !== undefined) values.language = accountLanguage
  if (accountTheme === 'light' || accountTheme === 'dark') values.theme = accountTheme
  return values
}

export interface CompletionPayloadInput {
  theme?: AccountTheme
}

export interface CompletionPayload {
  completeOnboarding: true
  theme?: AccountTheme
}

/**
 * The request that finishes or skips onboarding. The language order is only ever saved by step 2;
 * a theme is only sent when the reader picked one.
 */
export const completionPayload = ({ theme }: CompletionPayloadInput): CompletionPayload => {
  const payload: CompletionPayload = { completeOnboarding: true }
  if (theme === 'light' || theme === 'dark') payload.theme = theme
  return payload
}

export interface ApplyOnSignInInput {
  userId: number
  onboardedAt: string | null | undefined
  /** The user id the account values were last applied for, or null. */
  appliedForId: number | null
}

/**
 * True for the first user object of an id that carries the profile fields. Login and registration
 * dispatch the auth-service user first (no profile fields, `onboardedAt` undefined); the profile
 * follows. Later refreshes of the same id never re-apply.
 */
export const shouldApplyOnSignIn = ({
  userId,
  onboardedAt,
  appliedForId,
}: ApplyOnSignInInput): boolean => onboardedAt !== undefined && appliedForId !== userId

export interface OpenOnboardingInput {
  status: AuthStatus
  onboardedAt: string | null | undefined
  pathname: string
  dismissed: boolean
}

const normalizePath = (pathname: string): string =>
  pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname

export const shouldOpenOnboarding = ({
  status,
  onboardedAt,
  pathname,
  dismissed,
}: OpenOnboardingInput): boolean =>
  status === AuthStatus.AUTHENTICATED &&
  onboardedAt === null &&
  !dismissed &&
  !ONBOARDING_EXCLUDED_PATHS.includes(normalizePath(pathname))

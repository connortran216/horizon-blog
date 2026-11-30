import { describe, expect, it } from 'vitest'

import { AuthStatus } from '../../core/types/auth.types'
import {
  completionPayload,
  shouldApplyOnSignIn,
  shouldOpenOnboarding,
  valuesToApplyOnSignIn,
} from './accountSync.logic'

const ONBOARDED = '2026-11-30T10:00:00Z'

describe('valuesToApplyOnSignIn', () => {
  it('applies account language and theme when onboarded', () => {
    expect(
      valuesToApplyOnSignIn({
        onboardedAt: ONBOARDED,
        accountLanguage: 'vi',
        accountTheme: 'dark',
      }),
    ).toEqual({ language: 'vi', theme: 'dark' })
  })

  it('keeps the browser theme when the account theme is null', () => {
    expect(
      valuesToApplyOnSignIn({ onboardedAt: ONBOARDED, accountLanguage: 'en', accountTheme: null }),
    ).toEqual({ language: 'en' })
  })

  it('applies nothing before onboarding', () => {
    expect(
      valuesToApplyOnSignIn({ onboardedAt: null, accountLanguage: 'both', accountTheme: 'dark' }),
    ).toEqual({})
    expect(
      valuesToApplyOnSignIn({
        onboardedAt: undefined,
        accountLanguage: 'both',
        accountTheme: 'dark',
      }),
    ).toEqual({})
  })
})

describe('completionPayload', () => {
  it('adds the browser language to a skip only when it is not both', () => {
    expect(completionPayload({ browserLanguage: 'vi', step2Saved: false })).toEqual({
      completeOnboarding: true,
      preferredLanguage: 'vi',
    })
    expect(completionPayload({ browserLanguage: 'both', step2Saved: false })).toEqual({
      completeOnboarding: true,
    })
  })

  it('adds the browser language to Finish when step 2 was skipped', () => {
    expect(completionPayload({ browserLanguage: 'en', step2Saved: false, theme: 'dark' })).toEqual({
      completeOnboarding: true,
      preferredLanguage: 'en',
      theme: 'dark',
    })
  })

  it('leaves the language out once step 2 saved it', () => {
    expect(completionPayload({ browserLanguage: 'en', step2Saved: true, theme: 'light' })).toEqual({
      completeOnboarding: true,
      theme: 'light',
    })
  })
})

describe('shouldApplyOnSignIn', () => {
  it('waits for the profile-backed user before applying', () => {
    expect(shouldApplyOnSignIn({ userId: 1, onboardedAt: undefined, appliedForId: null })).toBe(
      false,
    )
    expect(shouldApplyOnSignIn({ userId: 1, onboardedAt: ONBOARDED, appliedForId: null })).toBe(
      true,
    )
    expect(shouldApplyOnSignIn({ userId: 1, onboardedAt: null, appliedForId: null })).toBe(true)
  })

  it('does not apply twice for the same id but does for another account', () => {
    expect(shouldApplyOnSignIn({ userId: 1, onboardedAt: ONBOARDED, appliedForId: 1 })).toBe(false)
    expect(shouldApplyOnSignIn({ userId: 2, onboardedAt: ONBOARDED, appliedForId: 1 })).toBe(true)
  })
})

describe('shouldOpenOnboarding', () => {
  const open = {
    status: AuthStatus.AUTHENTICATED,
    onboardedAt: null,
    pathname: '/blog',
    dismissed: false,
  }

  it('opens only for an authenticated account with onboarded_at null', () => {
    expect(shouldOpenOnboarding(open)).toBe(true)
    expect(shouldOpenOnboarding({ ...open, status: AuthStatus.LOADING })).toBe(false)
    expect(shouldOpenOnboarding({ ...open, status: AuthStatus.UNAUTHENTICATED })).toBe(false)
    expect(shouldOpenOnboarding({ ...open, onboardedAt: ONBOARDED })).toBe(false)
  })

  it('never opens on auth pages or the editor', () => {
    for (const pathname of [
      '/login',
      '/login/callback',
      '/register',
      '/oauth/authorize',
      '/blog-editor',
      '/blog-editor/publish',
      '/login/',
    ]) {
      expect(shouldOpenOnboarding({ ...open, pathname })).toBe(false)
    }
  })

  it('never opens when onboarded_at is absent', () => {
    expect(shouldOpenOnboarding({ ...open, onboardedAt: undefined })).toBe(false)
  })

  it('does not reopen after dismissal in the same page session', () => {
    expect(shouldOpenOnboarding({ ...open, dismissed: true })).toBe(false)
  })
})

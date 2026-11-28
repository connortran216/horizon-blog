import { describe, expect, it } from 'vitest'

import {
  buildGoogleSsoStartUrl,
  getOAuthErrorMessage,
  normalizeRedirectTo,
  parseOAuthCallbackFragment,
} from './googleSso'

describe('Google SSO redirect handling', () => {
  it.each(['https://evil.example/path', '//evil.example/path', 'javascript:alert(1)', 'profile'])(
    'rejects unsafe destination %s',
    (destination) => {
      expect(normalizeRedirectTo(destination)).toBe('/')
    },
  )

  it.each(['/.//evil.com', '/..//evil.com', '/%2e//evil.com', '/./\\evil.com'])(
    'rejects a destination that normalises to another origin: %s',
    (destination) => {
      expect(normalizeRedirectTo(destination)).toBe('/')
    },
  )

  it.each(['/a/b/c', '/profile/example?tab=1#top', '/blog/a//b'])(
    'keeps the legitimate nested path %s',
    (destination) => {
      expect(normalizeRedirectTo(destination)).toBe(destination)
    },
  )

  it('keeps a safe relative destination and never exposes a token field', () => {
    const result = parseOAuthCallbackFragment(
      '#redirect_to=%2Fprofile%2Fexample&token=must-not-be-consumed',
    )

    expect(result).toEqual({ redirectTo: '/profile/example', error: null })
    expect(result).not.toHaveProperty('token')
  })

  it('maps an account conflict without exposing provider details', () => {
    const message = getOAuthErrorMessage('oauth_account_conflict')

    expect(message).toBe('An account already uses this email. Sign in with your existing method.')
    expect(message).not.toContain('Google account')
  })

  it('keeps /blog-editor as the SSO redirect_to', () => {
    const url = new URL(buildGoogleSsoStartUrl('/blog-editor'))

    expect(url.searchParams.get('redirect_to')).toBe('/blog-editor')
  })
})

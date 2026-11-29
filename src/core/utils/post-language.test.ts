import { describe, expect, it } from 'vitest'
import { OG_LOCALE_BY_LANGUAGE, POST_LANGUAGES, normalizePostLanguage } from './post-language.mjs'

describe('normalizePostLanguage', () => {
  it('keeps en and vi', () => {
    expect(normalizePostLanguage('en')).toBe('en')
    expect(normalizePostLanguage('vi')).toBe('vi')
    expect(POST_LANGUAGES).toEqual(['en', 'vi'])
  })

  it('maps anything else, null and undefined to null', () => {
    for (const value of ['EN', 'fr', '', ' en', 0, {}, [], null, undefined]) {
      expect(normalizePostLanguage(value)).toBeNull()
    }
  })

  it('maps languages to Open Graph locales', () => {
    expect(OG_LOCALE_BY_LANGUAGE).toEqual({ en: 'en_US', vi: 'vi_VN' })
  })
})

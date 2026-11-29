import { describe, expect, it } from 'vitest'
import {
  LANGUAGE_PRIORITY_STORAGE_KEY,
  languageOptionLabel,
  languagePriorityParam,
  parseLanguagePriority,
} from './language-priority'

describe('parseLanguagePriority', () => {
  it('defaults to both for missing, unknown and mixed-case values', () => {
    for (const value of [undefined, null, '', 'fr', 'EN', 'Vi', 'both ', 3, {}]) {
      expect(parseLanguagePriority(value)).toBe('both')
    }
    expect(parseLanguagePriority('en')).toBe('en')
    expect(parseLanguagePriority('vi')).toBe('vi')
    expect(parseLanguagePriority('both')).toBe('both')
  })
})

describe('languagePriorityParam', () => {
  it('sends no parameter for both', () => {
    expect(languagePriorityParam('both')).toBeUndefined()
    expect(languagePriorityParam(undefined)).toBeUndefined()
    expect(languagePriorityParam('en')).toBe('en')
    expect(languagePriorityParam('vi')).toBe('vi')
  })
})

describe('languageOptionLabel', () => {
  it('labels each option', () => {
    expect(languageOptionLabel('both')).toBe('Both languages')
    expect(languageOptionLabel('en')).toBe('English first')
    expect(languageOptionLabel('vi')).toBe('Vietnamese first')
  })
})

it('uses the browser storage key from the spec', () => {
  expect(LANGUAGE_PRIORITY_STORAGE_KEY).toBe('horizon_blog_language_priority')
})

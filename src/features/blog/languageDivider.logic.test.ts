import { describe, expect, it } from 'vitest'
import { languageDividerPlacement } from './languageDivider.logic'

const en = { language: 'en' as const }
const vi = { language: 'vi' as const }
const unknown = { language: null }

const base = { grouped: true, languageFiltered: false, page: 1 }

describe('languageDividerPlacement', () => {
  it('none for search results', () => {
    expect(
      languageDividerPlacement({ ...base, grouped: false, posts: [en, vi], echo: 'en' }),
    ).toEqual({
      kind: 'none',
    })
  })

  it('none with a language filter', () => {
    expect(
      languageDividerPlacement({ ...base, languageFiltered: true, posts: [en, vi], echo: 'en' }),
    ).toEqual({ kind: 'none' })
  })

  it('none for both or a missing echo', () => {
    expect(languageDividerPlacement({ ...base, posts: [en, vi], echo: 'both' })).toEqual({
      kind: 'none',
    })
    expect(languageDividerPlacement({ ...base, posts: [en, vi], echo: undefined })).toEqual({
      kind: 'none',
    })
  })

  it('none when every post is in the preferred language', () => {
    expect(languageDividerPlacement({ ...base, posts: [en, en], echo: 'en' })).toEqual({
      kind: 'none',
    })
    expect(languageDividerPlacement({ ...base, posts: [], echo: 'en' })).toEqual({ kind: 'none' })
  })

  it('notice when page 1 starts with another language', () => {
    expect(languageDividerPlacement({ ...base, posts: [vi, vi], echo: 'en' })).toEqual({
      kind: 'notice',
      language: 'en',
    })
  })

  it('divider at the top of a later page that starts with another language', () => {
    expect(languageDividerPlacement({ ...base, page: 2, posts: [vi, vi], echo: 'en' })).toEqual({
      kind: 'divider',
      index: 0,
      language: 'en',
    })
  })

  it('divider before the first post with another language', () => {
    expect(languageDividerPlacement({ ...base, posts: [vi, vi, en, vi], echo: 'vi' })).toEqual({
      kind: 'divider',
      index: 2,
      language: 'vi',
    })
  })

  it('treats a null language as another language', () => {
    expect(languageDividerPlacement({ ...base, posts: [en, unknown, vi], echo: 'en' })).toEqual({
      kind: 'divider',
      index: 1,
      language: 'en',
    })
    expect(languageDividerPlacement({ ...base, posts: [{}], echo: 'en' })).toEqual({
      kind: 'notice',
      language: 'en',
    })
  })

  it('follows the echo, not what was asked for', () => {
    // Asked for vi first but the backend applied en: the divider is drawn for en.
    expect(languageDividerPlacement({ ...base, posts: [en, vi], echo: 'en' })).toMatchObject({
      kind: 'divider',
      language: 'en',
    })
  })
})

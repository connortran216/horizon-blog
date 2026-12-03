import { describe, expect, it } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import {
  SEARCH_DEBOUNCE_MAX_MS,
  SEARCH_DEBOUNCE_MS,
  SEARCH_DEBOUNCE_STEP_MS,
  SEARCH_MAX_CHARS,
  SEARCH_MIN_CHARS,
  fullSearchPath,
  searchAnnouncement,
  searchQuery,
  searchStatus,
  opensSearch,
} from './search.logic'
import type { SiteSearchResult } from './search.types'

const result = (over: Partial<SiteSearchResult> = {}): SiteSearchResult => ({
  posts: [],
  postTotal: 0,
  authors: [],
  topics: [],
  ...over,
})

const post = { id: '1', title: 'T' } as SiteSearchResult['posts'][number]
const author = { id: 1, name: 'A', postCount: 1, href: '/authors/a-x' }
const topic = { slug: 'ai', name: 'AI', postCount: 1, href: '/topics/ai' }

describe('search constants', () => {
  it('uses a 2 character floor, a 100 character cap and a 450 ms debounce', () => {
    expect([SEARCH_MIN_CHARS, SEARCH_MAX_CHARS, SEARCH_DEBOUNCE_MS]).toEqual([2, 100, 450])
  })

  it('grows the debounce by 250 ms after an aborted request, up to 1000 ms', () => {
    expect([SEARCH_DEBOUNCE_STEP_MS, SEARCH_DEBOUNCE_MAX_MS]).toEqual([250, 1000])
  })
})

describe('searchQuery', () => {
  it('does not request below 2 characters', () => {
    expect(searchQuery('').requestable).toBe(false)
    expect(searchQuery('   ').requestable).toBe(false)
    expect(searchQuery(' a ').requestable).toBe(false)
    expect(searchQuery(' go ')).toMatchObject({ q: 'go', requestable: true })
  })

  it('counts characters, not UTF-16 units', () => {
    expect(searchQuery('😀').requestable).toBe(false)
    expect(searchQuery('😀😀').requestable).toBe(true)
  })

  it('trims and caps at 100 characters', () => {
    const long = ` ${'x'.repeat(150)} `

    expect(searchQuery(long).q).toBe('x'.repeat(100))
    expect(searchQuery('é'.repeat(101)).q).toBe('é'.repeat(100))
    expect(searchQuery('😀'.repeat(101)).q).toBe('😀'.repeat(100))
  })

  it('sends the text as typed, with its accents', () => {
    expect(searchQuery(' Nguyễn ').q).toBe('Nguyễn')
  })

  it('never requests the literal undefined or null, or a NUL', () => {
    for (const value of ['undefined', 'null', ' Null ', 'UNDEFINED', 'a\u0000b']) {
      const parsed = searchQuery(value)
      expect(parsed.requestable).toBe(false)
      expect(parsed.rejected).toBe(true)
    }
    expect(searchQuery('nullable').requestable).toBe(true)
    expect(searchQuery('a').rejected).toBe(false)
  })
})

describe('searchStatus', () => {
  const base = { input: 'go', loading: false, error: null, result: null }

  it('shows the hint below 2 characters', () => {
    expect(searchStatus({ ...base, input: 'g' })).toBe('hint')
    expect(searchStatus({ ...base, input: '  ' })).toBe('hint')
  })

  it('treats a reserved word as nothing found, without a request', () => {
    expect(searchStatus({ ...base, input: 'null' })).toBe('empty')
  })

  it('is loading until an answer for this query arrives', () => {
    expect(searchStatus({ ...base, loading: true })).toBe('loading')
    expect(searchStatus({ ...base, loading: true, result: result({ posts: [post] }) })).toBe(
      'loading',
    )
  })

  it('separates results from an empty answer', () => {
    expect(searchStatus({ ...base, result: result({ posts: [post] }) })).toBe('results')
    expect(searchStatus({ ...base, result: result({ topics: [topic] }) })).toBe('results')
    expect(searchStatus({ ...base, result: result() })).toBe('empty')
  })

  it('maps a 429 to rate-limited and other failures to error', () => {
    expect(searchStatus({ ...base, error: new ApiError('slow down', 429) })).toBe('rate-limited')
    expect(searchStatus({ ...base, error: new ApiError('boom', 500) })).toBe('error')
    expect(searchStatus({ ...base, error: new ApiError('missing', 404) })).toBe('error')
    expect(searchStatus({ ...base, error: new TypeError('Failed to fetch') })).toBe('error')
  })
})

describe('searchAnnouncement', () => {
  it('announces only the non-empty groups', () => {
    expect(
      searchAnnouncement(result({ posts: [post, post], authors: [author], topics: [topic] })),
    ).toBe('2 blogs, 1 author and 1 topic found.')
    expect(searchAnnouncement(result({ authors: [author] }))).toBe('1 author found.')
    expect(searchAnnouncement(result({ posts: [post], topics: [topic] }))).toBe(
      '1 blog and 1 topic found.',
    )
  })

  it('says nothing for an empty result', () => {
    expect(searchAnnouncement(result())).toBe('')
  })
})

describe('fullSearchPath', () => {
  it('builds the full search path with an encoded query', () => {
    expect(fullSearchPath('go')).toBe('/blog?q=go')
    expect(fullSearchPath('c# & go?')).toBe('/blog?q=c%23+%26+go%3F')
    expect(fullSearchPath('Nguyễn')).toBe('/blog?q=Nguy%E1%BB%85n')
  })

  it('goes to the plain list for an empty query', () => {
    expect(fullSearchPath('')).toBe('/blog')
  })
})

describe('opensSearch', () => {
  const press = (overrides: Partial<Parameters<typeof opensSearch>[0]>) =>
    opensSearch({
      key: '/',
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: { tagName: 'BODY' },
      ...overrides,
    })

  it('opens on a bare slash and on Cmd/Ctrl+K', () => {
    expect(press({})).toBe(true)
    expect(press({ key: 'k', metaKey: true })).toBe(true)
    expect(press({ key: 'K', ctrlKey: true })).toBe(true)
  })

  it('ignores a plain k and a modified slash', () => {
    expect(press({ key: 'k' })).toBe(false)
    expect(press({ key: '/', ctrlKey: true })).toBe(false)
    expect(press({ key: 'k', metaKey: true, shiftKey: true })).toBe(false)
  })

  it('leaves text fields, the editor and IME composition alone', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(press({ target: { tagName } })).toBe(false)
      expect(press({ key: 'k', metaKey: true, target: { tagName } })).toBe(false)
    }
    expect(press({ key: 'k', ctrlKey: true, target: { isContentEditable: true } })).toBe(false)
    expect(press({ isComposing: true })).toBe(false)
  })
})

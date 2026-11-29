import { describe, expect, it } from 'vitest'
import {
  hasArchiveFilters,
  readArchiveFilters,
  removeArchiveFilters,
  showsSeriesShelf,
  writeArchiveFilter,
} from './blogArchiveQuery.logic'

const params = (query: string) => new URLSearchParams(query)

describe('readArchiveFilters', () => {
  it('reads valid filters', () => {
    expect(readArchiveFilters(params('topic=engineering&language=vi&sort=most_read'))).toEqual({
      topic: 'engineering',
      language: 'vi',
      sort: 'most_read',
      invalidKeys: [],
    })
  })

  it('defaults to latest and no filters', () => {
    expect(readArchiveFilters(params(''))).toEqual({ sort: 'latest', invalidKeys: [] })
    expect(readArchiveFilters(params('q=x&tags=a&page=2'))).toEqual({
      sort: 'latest',
      invalidKeys: [],
    })
  })

  it('flags an unknown language, an unknown sort and a non-slug topic as invalid', () => {
    const filters = readArchiveFilters(params('topic=Not%20A%20Slug&language=fr&sort=popular'))

    expect(filters).toEqual({ sort: 'latest', invalidKeys: ['topic', 'language', 'sort'] })
  })

  it('flags empty values and the strings undefined and null as invalid', () => {
    for (const query of [
      'topic=',
      'language=',
      'sort=',
      'language=undefined',
      'sort=null',
      'topic=NULL',
    ]) {
      const filters = readArchiveFilters(params(query))
      expect(filters.invalidKeys).toHaveLength(1)
      expect(filters.topic).toBeUndefined()
      expect(filters.language).toBeUndefined()
      expect(filters.sort).toBe('latest')
    }
  })

  it('treats a mixed-case language as invalid rather than guessing', () => {
    expect(readArchiveFilters(params('language=EN')).invalidKeys).toEqual(['language'])
  })

  it('keeps a valid unknown slug', () => {
    expect(readArchiveFilters(params('topic=no-such-topic')).topic).toBe('no-such-topic')
  })
})

describe('writeArchiveFilter', () => {
  it('omits defaults when writing', () => {
    expect(writeArchiveFilter(params('sort=most_read'), 'sort', 'latest').toString()).toBe('')
    expect(writeArchiveFilter(params('topic=ai'), 'topic', undefined).toString()).toBe('')
    expect(writeArchiveFilter(params('language=vi'), 'language', undefined).toString()).toBe('')
    expect(writeArchiveFilter(params(''), 'sort', 'most_read').toString()).toBe('sort=most_read')
  })

  it('never writes a value that is not allowed', () => {
    expect(writeArchiveFilter(params('q=x'), 'language', 'fr').toString()).toBe('q=x')
    expect(writeArchiveFilter(params('q=x'), 'topic', '').toString()).toBe('q=x')
    expect(writeArchiveFilter(params('q=x'), 'sort', 'undefined').toString()).toBe('q=x')
  })

  it('clears page on every filter change', () => {
    for (const [key, value] of [
      ['topic', 'ai'],
      ['language', 'en'],
      ['sort', 'most_read'],
      ['topic', undefined],
    ] as const) {
      expect(writeArchiveFilter(params('page=4&q=x'), key, value).has('page')).toBe(false)
    }
    expect(writeArchiveFilter(params('page=4&q=x'), 'topic', 'ai').get('q')).toBe('x')
  })

  it('removes several filters and the page together', () => {
    expect(
      removeArchiveFilters(params('topic=ai&language=en&sort=most_read&page=2&q=x'), [
        'topic',
        'language',
        'sort',
      ]).toString(),
    ).toBe('q=x')
  })
})

describe('showsSeriesShelf', () => {
  const base = { page: 1, q: '', tags: [] as string[], sort: 'latest' as const, searchInput: '' }

  it('shows the Series shelf only on page 1 of the default view', () => {
    expect(showsSeriesShelf(base)).toBe(true)
    expect(showsSeriesShelf({ ...base, page: 2 })).toBe(false)
    expect(showsSeriesShelf({ ...base, q: 'x' })).toBe(false)
    expect(showsSeriesShelf({ ...base, tags: ['a'] })).toBe(false)
    expect(showsSeriesShelf({ ...base, topic: 'ai' })).toBe(false)
    expect(showsSeriesShelf({ ...base, language: 'vi' })).toBe(false)
    expect(showsSeriesShelf({ ...base, sort: 'most_read' })).toBe(false)
    expect(showsSeriesShelf({ ...base, searchInput: ' typing ' })).toBe(false)
  })
})

describe('hasArchiveFilters', () => {
  it('counts search, tags, topic and language but not sort', () => {
    expect(hasArchiveFilters({})).toBe(false)
    expect(hasArchiveFilters({ q: 'x' })).toBe(true)
    expect(hasArchiveFilters({ tags: ['a'] })).toBe(true)
    expect(hasArchiveFilters({ topic: 'ai' })).toBe(true)
    expect(hasArchiveFilters({ language: 'en' })).toBe(true)
  })
})

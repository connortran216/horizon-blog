import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  MAX_AUTHOR_ID,
  authorCanonicalRedirect,
  decodePublicAuthorCode,
  encodePublicAuthorId,
  isLegacyAuthorSlug,
  legacyAuthorSlug,
  parseAuthorRouteSegment,
  slugifyAuthorName,
  toPublicAuthorPath,
} from './public-author-code.mjs'
import { encodePublicPostId } from './public-post-code.mjs'

const SAMPLE_IDS = [1, 2, 42, 1000, 2 ** 31, Number.MAX_SAFE_INTEGER]

// Deterministic generator so the property-style cases are reproducible.
const seededIds = (count: number) => {
  let state = 0x2545f491
  const ids: number[] = []
  while (ids.length < count) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const high = state % 2 ** 21
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const id = high * 2 ** 32 + state
    if (id > 0 && Number.isSafeInteger(id)) ids.push(id)
  }
  return ids
}

describe('public author codes', () => {
  it('keeps stable vectors for permanent author links', () => {
    expect(encodePublicAuthorId(1)).toBe('aa1K2Lroie')
    expect(encodePublicAuthorId(2)).toBe('aKEBcbbuWx')
    expect(encodePublicAuthorId(42)).toBe('a7K6v8jah9')
    expect(encodePublicAuthorId(1000)).toBe('aHyOU1vxY5')
    expect(encodePublicAuthorId(Number.MAX_SAFE_INTEGER)).toBe('aQLu4cQARu')
  })

  it('uses a multiplier whose modular inverse modulo 2^53 is the pinned one', () => {
    const modulus = 1n << 53n
    expect((5559060566555523n * 6342838788205355n) % modulus).toBe(1n)
  })

  it.each([...SAMPLE_IDS, ...seededIds(200)])('round trips supported author id %s', (id) => {
    const code = encodePublicAuthorId(id)
    expect(code).toHaveLength(10)
    expect(decodePublicAuthorCode(code)).toBe(String(id))
  })

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, 'abc', '01', ''])(
    'rejects unsupported author id %s',
    (id) => {
      expect(() => encodePublicAuthorId(id)).toThrow('positive safe integer')
    },
  )

  it.each([
    undefined,
    null,
    '',
    '88',
    'aa1K2Lroi',
    'aa1K2Lroie0',
    'xa1K2Lroie',
    'a!!!!!!!!!',
    'azzzzzzzzz',
  ])('rejects malformed or non-canonical code %s', (code) => {
    expect(decodePublicAuthorCode(code)).toBeUndefined()
  })

  it.each([...SAMPLE_IDS, ...seededIds(50)])(
    'rejects the post code of %s as an author code',
    (id) => {
      expect(decodePublicAuthorCode(encodePublicPostId(id))).toBeUndefined()
    },
  )

  it('gives same-name authors different paths', () => {
    const first = toPublicAuthorPath(1, 'Connor Tran')
    const second = toPublicAuthorPath(2, 'Connor Tran')
    expect(first).toBe('/authors/connor-tran-aa1K2Lroie')
    expect(second).toBe('/authors/connor-tran-aKEBcbbuWx')
    expect(first).not.toBe(second)
  })

  it('falls back to "author" for a name with no slug characters', () => {
    expect(toPublicAuthorPath(1, '???')).toBe('/authors/author-aa1K2Lroie')
    expect(toPublicAuthorPath(1, undefined)).toBe('/authors/author-aa1K2Lroie')
  })
})

describe('slugifyAuthorName', () => {
  it('strips diacritics so the app and the gateway agree', () => {
    expect(slugifyAuthorName('Cảnh Trần Tuấn')).toBe('canh-tran-tuan')
    expect(legacyAuthorSlug('Cảnh Trần Tuấn')).toBe('cnh-trn-tun')
  })

  it('keeps the Vietnamese d with stroke, which NFD does not decompose', () => {
    expect(slugifyAuthorName('Đức')).toBe('duc')
    expect(slugifyAuthorName('Nguyễn Văn Đạt')).toBe('nguyen-van-dat')
    expect(slugifyAuthorName('Trần Tuấn Cảnh')).toBe('tran-tuan-canh')
    expect(slugifyAuthorName('Connor Tran')).toBe('connor-tran')
    expect(slugifyAuthorName('José Müller')).toBe('jose-muller')
  })

  it('is empty for a name with no usable characters', () => {
    expect(slugifyAuthorName('???')).toBe('')
  })
})

describe('parseAuthorRouteSegment', () => {
  it('parses a hyphenated name and keeps the last token as the code', () => {
    expect(parseAuthorRouteSegment('mary-jane-watson-aa1K2Lroie')).toEqual({
      form: 'code',
      id: '1',
      nameSlug: 'mary-jane-watson',
      fallbackSlug: 'mary-jane-watson-aa1K2Lroie',
    })
  })

  it('ignores a trailing slash', () => {
    expect(parseAuthorRouteSegment('connor-tran-aa1K2Lroie/')).toMatchObject({
      form: 'code',
      id: '1',
    })
  })

  it('treats a bare numeric segment as legacy id', () => {
    expect(parseAuthorRouteSegment('12')).toEqual({ form: 'legacy-id', id: '12' })
    expect(parseAuthorRouteSegment('99999999999999999999')).toBeUndefined()
  })

  it('treats a lowercase slug as legacy slug', () => {
    expect(parseAuthorRouteSegment('connor-tran')).toEqual({
      form: 'legacy-slug',
      slug: 'connor-tran',
    })
    expect(parseAuthorRouteSegment('12-connor')).toEqual({
      form: 'legacy-slug',
      slug: '12-connor',
    })
  })

  it('reads a decoded id above the database range as a legacy slug', () => {
    // `abrahamsen` and `abramovich` decode to ids far above int4, which no user
    // can have, so they are names and not codes.
    for (const slug of ['peter-abrahamsen', 'x-abramovich', 'john-abcdefghij']) {
      expect(parseAuthorRouteSegment(slug)).toEqual({ form: 'legacy-slug', slug })
    }
    expect(isLegacyAuthorSlug('john-abcdefghij')).toBe(true)
  })

  it('accepts a legacy numeric id only up to the database range', () => {
    expect(MAX_AUTHOR_ID).toBe(2147483647)
    expect(parseAuthorRouteSegment('2147483647')).toEqual({ form: 'legacy-id', id: '2147483647' })
    expect(parseAuthorRouteSegment('2147483648')).toBeUndefined()
    expect(parseAuthorRouteSegment('3000000000')).toBeUndefined()
  })

  it('still round trips the first and the last id in range through a route', () => {
    for (const id of [1, MAX_AUTHOR_ID]) {
      const segment = toPublicAuthorPath(id, 'Connor Tran').slice('/authors/'.length)
      expect(parseAuthorRouteSegment(segment)).toMatchObject({ form: 'code', id: String(id) })
    }
  })

  it('refuses to build an author path for an id above the database range', () => {
    expect(() => toPublicAuthorPath(MAX_AUTHOR_ID + 1, 'Connor Tran')).toThrow(RangeError)
  })

  it('does not accept a post code as the code part', () => {
    expect(parseAuthorRouteSegment(`connor-tran-${encodePublicPostId(1)}`)).toBeUndefined()
  })

  it.each(['', 'Connor-Tran', 'connor--tran', '-aa1K2Lroie', 'connor_tran', 'a b'])(
    'rejects malformed author segment %j',
    (segment) => {
      expect(parseAuthorRouteSegment(segment)).toBeUndefined()
    },
  )

  it('rejects a mixed-case name part even with a valid code', () => {
    expect(parseAuthorRouteSegment('Connor-aa1K2Lroie')).toBeUndefined()
  })
})

describe('authorCanonicalRedirect', () => {
  it('redirects only when the segment differs', () => {
    expect(authorCanonicalRedirect('connor-tran-aa1K2Lroie', 1, 'Connor Tran')).toBeUndefined()
    expect(authorCanonicalRedirect('connor-tran-aa1K2Lroie/', 1, 'Connor Tran')).toBeUndefined()
    expect(authorCanonicalRedirect('old-name-aa1K2Lroie', 1, 'Connor Tran')).toBe(
      '/authors/connor-tran-aa1K2Lroie',
    )
    expect(authorCanonicalRedirect('connor-tran', 1, 'Connor Tran')).toBe(
      '/authors/connor-tran-aa1K2Lroie',
    )
    expect(authorCanonicalRedirect('1', 1, 'Connor Tran')).toBe('/authors/connor-tran-aa1K2Lroie')
  })

  it('carries the query through', () => {
    expect(authorCanonicalRedirect('1', 1, 'Connor Tran', '?page=2&utm_source=x')).toBe(
      '/authors/connor-tran-aa1K2Lroie?page=2&utm_source=x',
    )
  })

  it('never redirects a canonical path to a different one (no loops)', () => {
    for (const [id, name] of [
      [1, 'Cảnh Trần'],
      [2, '???'],
      [3, 'Mary-Jane  Watson'],
    ] as const) {
      const canonical = toPublicAuthorPath(id, name)
      const segment = canonical.slice('/authors/'.length)
      expect(authorCanonicalRedirect(segment, id, name)).toBeUndefined()
      expect(parseAuthorRouteSegment(segment)).toMatchObject({ form: 'code', id: String(id) })
    }
  })
})

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('author path construction', () => {
  it('no source file builds an author path by hand, by template or concatenation', () => {
    const offenders = walk('src')
      .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.(ts|tsx)$/.test(file))
      .filter((file) => {
        const source = readFileSync(file, 'utf8')
        return (
          source.includes('`/authors/${') ||
          /(['"])\/authors\/\1\s*\+/.test(source)
        )
      })

    expect(offenders).toEqual([])
  })
})

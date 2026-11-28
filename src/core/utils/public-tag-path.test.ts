import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  TAG_NAME_MAX_LENGTH,
  TAG_SITEMAP_MIN_POSTS,
  decodePublicTagSegment,
  normalizeTagKey,
  resolvePublicTagKey,
  tagResultBelongsToTag,
  toPublicTagPath,
} from './public-tag-path.mjs'

const NASTY_TAGS = [
  'khoa-học-máy-tính',
  'c++',
  'c#',
  'a/b',
  '100%',
  'a b',
  '%41',
  'hello?x=1&y=2',
  'tiếng-việt',
]

describe('toPublicTagPath', () => {
  it('encodes spaces, slashes and non-ASCII', () => {
    expect(toPublicTagPath('react')).toBe('/tags/react')
    expect(toPublicTagPath('a b')).toBe('/tags/a%20b')
    expect(toPublicTagPath('a/b')).toBe('/tags/a%2Fb')
    expect(toPublicTagPath('khoa-học')).toBe('/tags/khoa-h%E1%BB%8Dc')
    expect(toPublicTagPath('c++')).toBe('/tags/c%2B%2B')
    expect(toPublicTagPath('c#')).toBe('/tags/c%23')
    expect(toPublicTagPath('100%')).toBe('/tags/100%25')
  })

  it('trims surrounding whitespace', () => {
    expect(toPublicTagPath('  react  ')).toBe('/tags/react')
  })

  it('round trips through decodeURIComponent', () => {
    for (const tag of NASTY_TAGS) {
      const segment = toPublicTagPath(tag).slice('/tags/'.length)
      expect(segment).not.toContain('/')
      expect(decodeURIComponent(segment)).toBe(tag)
      expect(decodePublicTagSegment(segment)).toBe(tag)
    }
  })

  it('keeps the single-decode contract for a tag that looks encoded', () => {
    expect(toPublicTagPath('%41')).toBe('/tags/%2541')
    expect(decodePublicTagSegment('%2541')).toBe('%41')
  })
})

describe('decodePublicTagSegment', () => {
  it('returns undefined for a malformed percent sequence instead of throwing', () => {
    expect(decodePublicTagSegment('100%')).toBeUndefined()
    expect(decodePublicTagSegment('%E0%A4%A')).toBeUndefined()
    expect(decodePublicTagSegment('%ZZ')).toBeUndefined()
  })

  it('returns undefined for empty, blank or NUL segments', () => {
    expect(decodePublicTagSegment('')).toBeUndefined()
    expect(decodePublicTagSegment('%20')).toBeUndefined()
    expect(decodePublicTagSegment('a%00b')).toBeUndefined()
    expect(decodePublicTagSegment(undefined)).toBeUndefined()
  })
})

describe('TAG_SITEMAP_MIN_POSTS', () => {
  it('is 3', () => {
    expect(TAG_SITEMAP_MIN_POSTS).toBe(3)
  })
})

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('tag path construction', () => {
  it('no source file builds a tag path by hand, by template or concatenation', () => {
    const offenders = [...walk('src'), ...walk('scripts/seo')]
      .filter((file) => /\.(ts|tsx|mjs)$/.test(file) && !/\.test\.(ts|tsx|mjs)$/.test(file))
      .filter((file) => !file.endsWith('public-tag-path.mjs'))
      .filter((file) => {
        const source = readFileSync(file, 'utf8')
        return (
          /[`'"]\/tags\/\$\{/.test(source) ||
          /(['"`])\/tags\/\1\s*\+/.test(source) ||
          /['"]\/tags\/[^'"`]*['"]\s*\+/.test(source) ||
          /['"`]\/tags\/['"`]\s*\.concat/.test(source)
        )
      })

    expect(offenders).toEqual([])
  })
})

// The vectors are the ones in the backend's internal/tagname tests.
describe('normalizeTagKey', () => {
  it('hyphenates inner whitespace and trims', () => {
    const cases: Record<string, string> = {
      'system  design': 'system-design',
      '  Web\tDevelopment': 'web-development',
      'a\u00a0b\n c': 'a-b-c',
      golang: 'golang',
      '   ': '',
      '': '',
      React: 'react',
      ' react ': 'react',
      'a b': 'a-b',
    }
    for (const [input, want] of Object.entries(cases)) {
      expect(normalizeTagKey(input), `input ${JSON.stringify(input)}`).toBe(want)
    }
  })

  it('strips invisible characters', () => {
    const cases: Record<string, string> = {
      'database\u200b': 'database',
      '\ufeffdata\u00adbase': 'database',
      'a\u2060b': 'ab',
      'da\x00ta': 'data',
    }
    for (const [input, want] of Object.entries(cases)) {
      expect(normalizeTagKey(input), `input ${JSON.stringify(input)}`).toBe(want)
    }
  })

  it('strips the filler characters, alone or inside a name', () => {
    for (const filler of ['\u034f', '\u115f', '\u1160', '\u3164', '\u2800']) {
      expect(normalizeTagKey(`g${filler}o`)).toBe('go')
      expect(normalizeTagKey(filler)).toBe('')
    }
  })

  it('unifies precomposed and decomposed Vietnamese and keeps diacritics', () => {
    const cases = [
      ['việt nam', 'vie\u0302\u0323t nam', 'việt-nam'],
      ['Lập Trình', 'La\u0323\u0302p Tri\u0300nh', 'lập-trình'],
      ['Đồ họa', '\u0110o\u0302\u0300 ho\u0323a', 'đồ-họa'],
    ]
    for (const [composed, decomposed, want] of cases) {
      expect(normalizeTagKey(composed)).toBe(want)
      expect(normalizeTagKey(decomposed)).toBe(want)
    }
    expect(normalizeTagKey('ma')).not.toBe(normalizeTagKey('mà'))
    expect(normalizeTagKey('MÀ')).toBe('mà')
  })

  it('lowercases one rune at a time, as the backend does', () => {
    expect(normalizeTagKey('\u0130')).toBe('i')
    expect(normalizeTagKey('\u03a3a\u03a3')).toBe('\u03c3a\u03c3')
  })

  it('is idempotent and never returns a name that needs trimming', () => {
    for (const input of ['React', ' a  b ', 'Khoa Học', 'c++', 'x\u200by']) {
      const key = normalizeTagKey(input)
      expect(normalizeTagKey(key)).toBe(key)
    }
  })
})

describe('resolvePublicTagKey', () => {
  it('returns the key of a usable tag', () => {
    expect(resolvePublicTagKey('React')).toBe('react')
    expect(resolvePublicTagKey('a b')).toBe('a-b')
  })

  it('refuses a name with no key, a comma, or more than the backend allows', () => {
    expect(TAG_NAME_MAX_LENGTH).toBe(50)
    expect(resolvePublicTagKey('\u200b')).toBeUndefined()
    expect(resolvePublicTagKey('   ')).toBeUndefined()
    expect(resolvePublicTagKey('react,go')).toBeUndefined()
    expect(resolvePublicTagKey(',')).toBeUndefined()
    expect(resolvePublicTagKey('a'.repeat(50))).toBe('a'.repeat(50))
    expect(resolvePublicTagKey('a'.repeat(51))).toBeUndefined()
    expect(resolvePublicTagKey('\u1ec7'.repeat(50))).toBe('\u1ec7'.repeat(50))
    expect(resolvePublicTagKey('\u1ec7'.repeat(51))).toBeUndefined()
  })

  it('refuses the keys . and .., which cannot be a URL path segment', () => {
    for (const name of ['.', '..', ' . ', '\u200b..']) {
      expect(resolvePublicTagKey(name), name).toBeUndefined()
    }
    expect(resolvePublicTagKey('...')).toBe('...')
    expect(resolvePublicTagKey('.a')).toBe('.a')
  })

  it('applies the length limit to the key, not to the raw name', () => {
    const padded = `a${'\u200b'.repeat(60)}b`
    expect(resolvePublicTagKey(padded)).toBe('ab')
    expect(resolvePublicTagKey(`a${' '.repeat(100)}`)).toBe('a')
    expect(resolvePublicTagKey('a b '.repeat(15))).toBeUndefined()
  })

  it('refuses absurdly long raw input cheaply', () => {
    expect(resolvePublicTagKey('a'.repeat(2000))).toBeUndefined()
    expect(resolvePublicTagKey(`a${'\u200b'.repeat(500)}`)).toBeUndefined()
  })
})

describe('tagResultBelongsToTag', () => {
  it('needs at least one post and every post carrying the tag', () => {
    expect(tagResultBelongsToTag('react', [])).toBe(false)
    expect(tagResultBelongsToTag('react', undefined)).toBe(false)
    expect(tagResultBelongsToTag('react', [{ tags: ['react'] }])).toBe(true)
    expect(tagResultBelongsToTag('react', [{ tags: ['api'] }])).toBe(false)
    expect(tagResultBelongsToTag('react', [{ tags: ['react'] }, { tags: ['api'] }])).toBe(false)
    expect(tagResultBelongsToTag('react', [{ tags: [] }])).toBe(false)
    expect(tagResultBelongsToTag('react', [{}])).toBe(false)
  })

  it('compares normalised keys, for string and object tags alike', () => {
    expect(tagResultBelongsToTag('react', [{ tags: ['React'] }])).toBe(true)
    expect(tagResultBelongsToTag('a-b', [{ tags: [{ name: 'A  B' }] }])).toBe(true)
    expect(tagResultBelongsToTag('a-b', [{ tags: ['a', { name: 'a b' }] }])).toBe(true)
  })
})

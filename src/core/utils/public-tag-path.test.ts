import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  TAG_SITEMAP_MIN_POSTS,
  decodePublicTagSegment,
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

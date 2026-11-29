import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  TOPIC_SITEMAP_MIN_POSTS,
  TOPIC_SLUG_MAX_LENGTH,
  isTopicSlug,
  resolvePublicTopicSegment,
  toPublicTopicPath,
  toTopicApiPath,
  topicResultBelongsToTopic,
} from './public-topic-path.mjs'

describe('isTopicSlug', () => {
  it('accepts slugs and refuses uppercase, spaces, double hyphens and 65 characters', () => {
    expect(isTopicSlug('engineering')).toBe(true)
    expect(isTopicSlug('ai')).toBe(true)
    expect(isTopicSlug('web-3-0')).toBe(true)
    expect(isTopicSlug('a'.repeat(TOPIC_SLUG_MAX_LENGTH))).toBe(true)

    expect(isTopicSlug('Engineering')).toBe(false)
    expect(isTopicSlug('a b')).toBe(false)
    expect(isTopicSlug('a--b')).toBe(false)
    expect(isTopicSlug('-a')).toBe(false)
    expect(isTopicSlug('a-')).toBe(false)
    expect(isTopicSlug('')).toBe(false)
    expect(isTopicSlug('a'.repeat(TOPIC_SLUG_MAX_LENGTH + 1))).toBe(false)
    expect(isTopicSlug('café')).toBe(false)
    expect(isTopicSlug(undefined)).toBe(false)
    expect(isTopicSlug(5)).toBe(false)
  })
})

describe('topic paths', () => {
  it('builds the page and API paths', () => {
    expect(toPublicTopicPath('engineering')).toBe('/topics/engineering')
    expect(toTopicApiPath('engineering')).toBe('/topics/engineering')
  })

  it('throws for a non-slug', () => {
    expect(() => toPublicTopicPath('Engineering')).toThrow(RangeError)
    expect(() => toPublicTopicPath('//evil.com')).toThrow(RangeError)
    expect(() => toTopicApiPath('a/b')).toThrow(RangeError)
    expect(() => toTopicApiPath('')).toThrow(RangeError)
  })
})

describe('resolvePublicTopicSegment', () => {
  it('returns the slug for a canonical segment', () => {
    expect(resolvePublicTopicSegment('engineering')).toEqual({
      slug: 'engineering',
      redirect: false,
    })
  })

  it('redirects a case variant to the lowercase slug', () => {
    expect(resolvePublicTopicSegment('Engineering')).toEqual({
      slug: 'engineering',
      redirect: true,
    })
  })

  it('redirects the percent-encoded form of a plain slug', () => {
    expect(resolvePublicTopicSegment('%65ngineering')).toEqual({
      slug: 'engineering',
      redirect: true,
    })
  })

  it('refuses a malformed percent sequence, NUL and nested segments', () => {
    expect(resolvePublicTopicSegment('%ZZ')).toBeUndefined()
    expect(resolvePublicTopicSegment('100%')).toBeUndefined()
    expect(resolvePublicTopicSegment('a%00b')).toBeUndefined()
    expect(resolvePublicTopicSegment('a%2Fb')).toBeUndefined()
    expect(resolvePublicTopicSegment('%2F%2Fevil.com')).toBeUndefined()
    expect(resolvePublicTopicSegment('%5Cevil.com')).toBeUndefined()
    expect(resolvePublicTopicSegment('a%0d%0ab')).toBeUndefined()
    expect(resolvePublicTopicSegment('%252F')).toBeUndefined()
    expect(resolvePublicTopicSegment('a b')).toBeUndefined()
    expect(resolvePublicTopicSegment('')).toBeUndefined()
    expect(resolvePublicTopicSegment(undefined)).toBeUndefined()
    expect(resolvePublicTopicSegment('a'.repeat(TOPIC_SLUG_MAX_LENGTH + 1))).toBeUndefined()
  })
})

describe('topicResultBelongsToTopic', () => {
  const post = (slug: string | null) => ({ topic: slug === null ? null : { slug } })

  it('trusts a list only when every post carries the topic', () => {
    expect(topicResultBelongsToTopic('ai', [post('ai'), post('ai')])).toBe(true)
    expect(topicResultBelongsToTopic('ai', [post('ai'), post('design')])).toBe(false)
    expect(topicResultBelongsToTopic('ai', [post('ai'), post(null)])).toBe(false)
    expect(topicResultBelongsToTopic('ai', [{}])).toBe(false)
    expect(topicResultBelongsToTopic('ai', undefined)).toBe(false)
  })

  it('treats an empty list as the topic own (emptiness is decided by total)', () => {
    expect(topicResultBelongsToTopic('ai', [])).toBe(true)
  })
})

describe('TOPIC_SITEMAP_MIN_POSTS', () => {
  it('is 1', () => {
    expect(TOPIC_SITEMAP_MIN_POSTS).toBe(1)
  })
})

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('topic path construction', () => {
  it('no source file builds a topic path by hand, by template or concatenation', () => {
    const offenders = [...walk('src'), ...walk('scripts/seo')]
      .filter((file) => /\.(ts|tsx|mjs)$/.test(file) && !/\.test\.(ts|tsx|mjs)$/.test(file))
      .filter((file) => !file.endsWith('public-topic-path.mjs'))
      .filter((file) => {
        const source = readFileSync(file, 'utf8')
        return (
          // Anywhere in a template, but not another route that ends in /topics (/admin/topics/${id}).
          /(?<![\w-])\/topics\/\$\{/.test(source) ||
          /(['"`])\/topics\/\1\s*\+/.test(source) ||
          /['"]\/topics\/[^'"`]*['"]\s*\+/.test(source) ||
          /['"`]\/topics\/['"`]\s*\.concat/.test(source)
        )
      })

    expect(offenders).toEqual([])
  })
})

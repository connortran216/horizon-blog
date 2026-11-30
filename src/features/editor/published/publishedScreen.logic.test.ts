import { describe, expect, it } from 'vitest'

import { toPublicPostPath } from '../../../core'
import type { PublicPostRecord } from '../../../core/types/blog.types'
import {
  publishedLinks,
  publishedPostId,
  publishedRedirect,
  sharedCardFields,
} from './publishedScreen.logic'

const post = (patch: Partial<PublicPostRecord> = {}): PublicPostRecord => ({
  id: 76,
  title: 'Postgres locks',
  content_markdown: 'Short body.',
  content_json: '{}',
  status: 'published',
  user_id: 1,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
  ...patch,
})

describe('published screen logic', () => {
  it('builds the absolute public link', () => {
    const links = publishedLinks(post(), 'https://blog.example.test', false)

    expect(links.publicPath).toBe(toPublicPostPath(76))
    expect(links.publicUrl).toBe(`https://blog.example.test${toPublicPostPath(76)}`)
  })

  it('adds the analytics path only with analytics:read:own', () => {
    expect(publishedLinks(post(), 'https://x.test', true).analyticsPath).toBe('/analytics/blog/76')
    expect(publishedLinks(post(), 'https://x.test', false).analyticsPath).toBeUndefined()
  })

  it('cuts the excerpt at 180 characters', () => {
    const fields = sharedCardFields(
      post({ content_markdown: 'word '.repeat(200) }),
      'https://blog.example.test',
    )

    // 180 characters of text plus the builder's ellipsis.
    expect(fields.excerpt.endsWith('...')).toBe(true)
    expect(fields.excerpt.length).toBeLessThanOrEqual(183)
    expect(fields.excerpt.length).toBeGreaterThan(170)
    expect(fields.title).toBe('Postgres locks')
    expect(fields.host).toBe('blog.example.test')
  })

  it("prefers the post's own description over an excerpt of the content", () => {
    const withDescription = {
      ...post({ content_markdown: 'Body text.' }),
      description: '  A written summary.  ',
    } as PublicPostRecord

    expect(sharedCardFields(withDescription, 'https://x.test').excerpt).toBe('A written summary.')
    expect(sharedCardFields(post(), 'https://x.test').excerpt).toBe('Short body.')
  })

  it('uses the chosen cover reference', () => {
    const fields = sharedCardFields(
      post({ content_markdown: '![hero](https://cdn.example.test/hero.png)\n\nText.' }),
      'https://x.test',
    )

    expect(fields.coverRef).toBe('https://cdn.example.test/hero.png')
    expect(sharedCardFields(post(), 'https://x.test').coverRef).toBeUndefined()
  })

  it('redirects a draft to the publish page', () => {
    expect(publishedRedirect(post({ status: 'draft' }))).toBe('publish')
    expect(publishedRedirect(post({ status: 'published' }))).toBeNull()
  })

  it('accepts only a positive integer id', () => {
    expect(publishedPostId('76')).toBe('76')
    for (const bad of [null, '', '0', '-3', '7a', '1.5']) expect(publishedPostId(bad)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'

import { selectPost, selectPosts, selectSeries, unbreakableCopy } from './content'

describe('gallery content selection', () => {
  it('serves a 120-character unbroken token in unbreakable mode', () => {
    expect(unbreakableCopy).toHaveLength(120)
    expect(unbreakableCopy).not.toMatch(/\s/u)

    const post = selectPost('unbreakable', 'present')
    expect(post.title).toBe(unbreakableCopy)
    expect(post.excerpt).toBe(unbreakableCopy)
    expect(post.tags).toContain(unbreakableCopy)

    expect(selectPosts('unbreakable', 'present')[0].title).toBe(unbreakableCopy)
    expect(selectSeries('unbreakable', 'present').title).toBe(unbreakableCopy)
  })

  it('leaves normal content untouched', () => {
    expect(selectPost('normal', 'present').title).not.toBe(unbreakableCopy)
  })
})

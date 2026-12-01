import { describe, expect, it } from 'vitest'

import type { PublicTopic } from '../../core'
import { topicsWithPosts } from './topics.presentation'

const topic = (slug: string, postCount: number, name = slug): PublicTopic => ({
  id: 1,
  slug,
  name,
  description: '',
  postCount,
})

describe('topicsWithPosts', () => {
  it('keeps only topics with posts, in the API order', () => {
    const links = topicsWithPosts([
      topic('engineering', 12, 'Engineering'),
      topic('ai', 0, 'AI'),
      topic('design', 3, 'Design'),
      topic('life', 1, 'Life'),
    ])

    expect(links.map((link) => link.name)).toEqual(['Engineering', 'Design', 'Life'])
    expect(links.map((link) => link.count)).toEqual([12, 3, 1])
  })

  it('builds each link from the slug', () => {
    expect(topicsWithPosts([topic('web-3', 2, 'Web 3')])).toEqual([
      { slug: 'web-3', name: 'Web 3', count: 2, href: '/topics/web-3' },
    ])
  })

  it('returns nothing for an empty list, and nothing for a list of empty topics', () => {
    expect(topicsWithPosts([])).toEqual([])
    expect(topicsWithPosts([topic('ai', 0)])).toEqual([])
  })

  it('skips an item that cannot link rather than throwing', () => {
    expect(topicsWithPosts([topic('Bad Slug', 5)])).toEqual([])
  })
})

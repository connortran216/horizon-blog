import { describe, expect, it } from 'vitest'

import { toPublicPostPath, type BlogPostSummary } from '../../core'
import {
  authorArchiveFacts,
  toAuthorIdentity,
  toAuthorPostSummary,
} from './authorArchive.presentation'

const post: BlogPostSummary = {
  id: '42',
  title: 'Indexes first',
  excerpt: 'Start with the read path.',
  author: { id: 7, username: 'Connor Tran' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  publishedAt: '2026-06-01T00:00:00Z',
  readingTime: 4,
  tags: ['database'],
  status: 'published',
  slug: '42',
}

describe('toAuthorPostSummary', () => {
  it('shows the API excerpt as the excerpt', () => {
    expect(toAuthorPostSummary(post).excerpt).toBe('Start with the read path.')
  })

  it('shows no table-of-contents text when the API excerpt has none', () => {
    const summary = toAuthorPostSummary({ ...post, excerpt: 'Why indexes matter for reads.' })

    expect(summary.excerpt).toBe('Why indexes matter for reads.')
    expect(summary.excerpt).not.toMatch(/table of contents/i)
  })

  it('invents nothing for an empty excerpt', () => {
    expect(toAuthorPostSummary({ ...post, excerpt: '' }).excerpt).toBeNull()
    expect(toAuthorPostSummary({ ...post, excerpt: '   ' }).excerpt).toBeNull()
  })

  it('maps the record onto a row that names no author', () => {
    const summary = toAuthorPostSummary(post)

    expect(summary.id).toBe('42')
    expect(summary.href).toBe(toPublicPostPath(42))
    expect(summary.title).toBe('Indexes first')
    expect(summary.cover).toBeNull()
    expect(summary.tags).toEqual(['database'])
    // The page is this author's archive; the row does not repeat their name.
    expect(summary.metadata.author).toBeNull()
    expect(summary.metadata.publishedAt).toBe('2026-06-01T00:00:00Z')
    expect(summary.metadata.updatedAt).toBe('2026-06-02T00:00:00Z')
  })

  it('falls back to the update date when the post was never published', () => {
    const summary = toAuthorPostSummary({ ...post, publishedAt: null })

    expect(summary.metadata.publishedAt).toBeNull()
    expect(summary.metadata.updatedAt).toBe('2026-06-02T00:00:00Z')
  })

  it('carries a long Vietnamese title through untruncated', () => {
    const longTitle =
      'Kiến trúc microservices và những cạm bẫy thường gặp khi mở rộng hệ thống xử lý ' +
      'hàng triệu bưu kiện mỗi ngày trong môi trường logistics đa quốc gia'

    expect(toAuthorPostSummary({ ...post, title: longTitle }).title).toBe(longTitle)
  })
})

describe('authorArchiveFacts', () => {
  it('omits the count entirely until it is known', () => {
    expect(authorArchiveFacts(null)).toEqual([{ kind: 'role', label: 'Public writer on Horizon' }])
  })

  it('pluralises the published count', () => {
    expect(authorArchiveFacts(1)[1].label).toBe('1 published blog')
    expect(authorArchiveFacts(12)[1].label).toBe('12 published blogs')
    expect(authorArchiveFacts(1200)[1].label).toBe('1,200 published blogs')
  })

  it('states zero rather than hiding it', () => {
    expect(authorArchiveFacts(0)[1].label).toBe('0 published blogs')
  })

  it('invents no follower or following counts', () => {
    expect(authorArchiveFacts(12).map((fact) => fact.kind)).toEqual(['role', 'posts'])
  })
})

describe('toAuthorIdentity', () => {
  it('carries the picture when there is one, and null when there is not', () => {
    expect(toAuthorIdentity({ id: 7, name: 'Connor Tran', avatar_url: 'https://x/a.png' })).toEqual(
      {
        name: 'Connor Tran',
        avatarUrl: 'https://x/a.png',
      },
    )
    expect(toAuthorIdentity({ id: 7, name: 'Connor Tran' })).toEqual({
      name: 'Connor Tran',
      avatarUrl: null,
    })
  })
})

import { describe, expect, it } from 'vitest'

import { actorsLabel, relativeTime, sentenceText } from './notifications.format'
import type { NotificationItem } from './notifications.types'

const item = (patch: Partial<NotificationItem> = {}): NotificationItem => ({
  id: 1,
  memberIds: [1],
  unreadIds: [1],
  type: 'post_comment',
  read: false,
  createdAt: '2026-12-03T08:15:00Z',
  actorCount: 1,
  actors: [{ id: 12, name: 'Minh' }],
  post: { id: 77, title: 'Postgres locks', href: '/blog/x' },
  commentAnchor: '#comments',
  ...patch,
})

describe('notification sentences', () => {
  it('writes the sentence for each type with and without others', () => {
    expect(sentenceText(item({ type: 'post_published' }))).toBe('Minh published Postgres locks')
    expect(sentenceText(item())).toBe('Minh commented on Postgres locks')
    expect(sentenceText(item({ type: 'comment_reply', actorCount: 4 }))).toBe(
      'Minh and 3 others replied to your comment on Postgres locks',
    )
    expect(sentenceText(item({ type: 'new_follower', post: null, actorCount: 3 }))).toBe(
      'Minh and 2 others followed you',
    )
    expect(sentenceText(item({ type: 'new_follower', post: null }))).toBe('Minh followed you')
  })

  it('uses "and 1 other"', () => {
    expect(actorsLabel(item({ actorCount: 2 }))).toBe('Minh and 1 other')
  })

  it('ends with the unavailable-blog phrase for a null post', () => {
    expect(sentenceText(item({ type: 'post_published', post: null }))).toBe(
      'Minh published a blog that is no longer available',
    )
  })
})

describe('relativeTime', () => {
  const now = Date.parse('2026-12-03T12:00:00Z')

  it('formats relative time', () => {
    expect(relativeTime('2026-12-03T11:55:00Z', now)).toBe('5 minutes ago')
    expect(relativeTime('2026-12-03T09:00:00Z', now)).toBe('3 hours ago')
    expect(relativeTime('2026-12-02T11:00:00Z', now)).toBe('yesterday')
    expect(relativeTime('2026-11-19T12:00:00Z', now)).toBe('2 weeks ago')
    expect(relativeTime('2026-12-03T11:59:50Z', now)).toBe('just now')
    expect(relativeTime('not a date', now)).toBe('')
  })
})

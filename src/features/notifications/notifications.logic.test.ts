import { describe, expect, it } from 'vitest'

import { dedupeDisplayGroups, unreadMemberIds } from './notifications.logic'
import type { NotificationItem } from './notifications.types'

const item = (patch: Partial<NotificationItem> & { id: number }): NotificationItem => ({
  memberIds: [patch.id],
  unreadIds: patch.read ? [] : [patch.id],
  type: 'post_comment',
  read: false,
  createdAt: '2026-12-03T08:15:00Z',
  actorCount: 1,
  actors: [{ id: patch.id, name: `Actor ${patch.id}` }],
  post: { id: 77, title: 'Post', href: '/blog/x' },
  commentAnchor: '#comments',
  ...patch,
})

describe('dedupeDisplayGroups', () => {
  it('merges groups of the same type, post and day into the newest', () => {
    const merged = dedupeDisplayGroups([item({ id: 9 }), item({ id: 4 })])

    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ id: 9, memberIds: [9, 4], actorCount: 2 })
    expect(merged[0].actors.map((actor) => actor.id)).toEqual([9, 4])
  })

  it('does not double count an actor present in both', () => {
    const shared = { id: 1, name: 'Same' }
    const merged = dedupeDisplayGroups([
      item({ id: 9, actors: [shared], actorCount: 1 }),
      item({ id: 4, actors: [shared], actorCount: 1 }),
    ])

    expect(merged[0].actorCount).toBe(1)
  })

  it('keeps groups of another type, post or day apart', () => {
    const list = [
      item({ id: 9 }),
      item({ id: 8, type: 'comment_reply' }),
      item({ id: 7, post: { id: 78, title: 'Other', href: '/blog/y' } }),
      item({ id: 6, createdAt: '2026-12-02T23:59:00Z' }),
    ]

    expect(dedupeDisplayGroups(list).map((entry) => entry.id)).toEqual([9, 8, 7, 6])
  })

  it('is read only when every merged group is read', () => {
    expect(dedupeDisplayGroups([item({ id: 9, read: true }), item({ id: 4 })])[0].read).toBe(false)
    expect(
      dedupeDisplayGroups([item({ id: 9, read: true }), item({ id: 4, read: true })])[0].read,
    ).toBe(true)
  })

  it('never merges items whose post is gone', () => {
    const gone = { post: null, type: 'post_published' as const, commentAnchor: undefined }

    expect(dedupeDisplayGroups([item({ id: 9, ...gone }), item({ id: 4, ...gone })])).toHaveLength(
      2,
    )
  })

  it('merges new followers of one day', () => {
    const follower = { type: 'new_follower' as const, post: null, commentAnchor: undefined }

    expect(
      dedupeDisplayGroups([item({ id: 9, ...follower }), item({ id: 4, ...follower })]),
    ).toHaveLength(1)
  })

  it('lists the unread member ids an open must mark', () => {
    const merged = dedupeDisplayGroups([item({ id: 9 }), item({ id: 4 })])[0]

    expect(unreadMemberIds(merged)).toEqual([9, 4])
    expect(unreadMemberIds(dedupeDisplayGroups([item({ id: 9, read: true })])[0])).toEqual([])
  })

  it('keeps only the unread groups of a mixed merge, so an open marks and counts just those', () => {
    const merged = dedupeDisplayGroups([item({ id: 9, read: true }), item({ id: 4 })])[0]

    expect(merged.memberIds).toEqual([9, 4])
    expect(merged.unreadIds).toEqual([4])
    expect(merged.read).toBe(false)
    expect(unreadMemberIds(merged)).toEqual([4])
  })
})

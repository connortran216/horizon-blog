import { describe, expect, it, vi } from 'vitest'

import { toPublicAuthorPath, toPublicPostPath } from '../../core'
import { NotificationsApi, type NotificationsHttpClient } from './notifications.api'
import { NotificationsService, clampUnreadCount } from './notifications.service'
import type { ApiNotificationGroup } from './notifications.types'

const group = (patch: Partial<ApiNotificationGroup> = {}): ApiNotificationGroup => ({
  id: 981,
  type: 'post_comment',
  read: false,
  created_at: '2026-12-03T08:15:00Z',
  actor_count: 4,
  actors: [
    { id: 12, name: 'Minh Nguyen', avatar_url: 'https://cdn.example/m.png' },
    { id: 13, name: 'Lan Tran' },
  ],
  post: { id: 77, title: 'Postgres locks in practice' },
  comment: { id: 5012, parent_id: 4990 },
  ...patch,
})

const setup = (list: unknown = { data: [group()], pagination: { has_more: false } }) => {
  const get = vi.fn(async (endpoint: string) =>
    endpoint === '/notifications/unread-count' ? { data: { unread_count: 7 } } : list,
  )
  const post = vi.fn(async () => ({ data: { marked: 1 } }))
  const http = { get, post } as unknown as NotificationsHttpClient

  return { http: { get, post }, service: new NotificationsService(new NotificationsApi(http)) }
}

describe('notifications service', () => {
  it('maps a grouped comment notification with its actors and link', async () => {
    const { service } = setup()
    const { items } = await service.list({ limit: 20 })

    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      id: 981,
      type: 'post_comment',
      read: false,
      actorCount: 4,
      commentAnchor: '#comments',
      post: { id: 77, title: 'Postgres locks in practice' },
    })
    expect(items[0].post?.href).toBe(toPublicPostPath(77))
    expect(items[0].actors.map((actor) => actor.name)).toEqual(['Minh Nguyen', 'Lan Tran'])
    expect(items[0].actors[0].avatarUrl).toBe('https://cdn.example/m.png')
    expect(items[0].memberIds).toEqual([981])
    expect(items[0].unreadIds).toEqual([981])
  })

  it('has no unread ids for a read group', async () => {
    const { service } = setup({ data: [group({ read: true })] })
    const [item] = (await service.list({ limit: 20 })).items

    expect(item.read).toBe(true)
    expect(item.unreadIds).toEqual([])
  })

  it("links a new follower to the first actor's page", async () => {
    const { service } = setup({
      data: [group({ type: 'new_follower', post: undefined, comment: undefined, actor_count: 1 })],
    })
    const [item] = (await service.list({ limit: 20 })).items

    expect(item.post).toBeNull()
    expect(item.commentAnchor).toBeUndefined()
    expect(item.actors[0].href).toBe(toPublicAuthorPath(12, 'Minh Nguyen'))
  })

  it('keeps an item with a null post without a link', async () => {
    const { service } = setup({ data: [group({ type: 'post_published', post: null })] })
    const [item] = (await service.list({ limit: 20 })).items

    expect(item.post).toBeNull()
  })

  it('drops an unknown type', async () => {
    const { service } = setup({ data: [group({ type: 'mystery' }), group({ id: 5 })] })

    expect((await service.list({ limit: 20 })).items.map((item) => item.id)).toEqual([5])
  })

  it('drops an actor link the helper refuses', async () => {
    const { service } = setup({
      data: [group({ actors: [{ id: Number.MAX_SAFE_INTEGER, name: 'Far Away' }] })],
    })
    const [item] = (await service.list({ limit: 20 })).items

    expect(item.actors[0]).toEqual({ id: Number.MAX_SAFE_INTEGER, name: 'Far Away' })
    expect(item.actors[0].href).toBeUndefined()
  })

  it('sends before only when given', async () => {
    const { http, service } = setup()
    await service.list({ limit: 20 })
    await service.list({ limit: 20, before: 950 })

    expect(http.get).toHaveBeenNthCalledWith(
      1,
      '/notifications',
      { limit: 20 },
      { signal: undefined },
    )
    expect(http.get).toHaveBeenNthCalledWith(
      2,
      '/notifications',
      { limit: 20, before: 950 },
      { signal: undefined },
    )
  })

  it('reads the cursor and has_more from the pagination', async () => {
    const { service } = setup({ data: [group()], pagination: { has_more: true, next_before: 950 } })

    expect(await service.list({ limit: 20 })).toMatchObject({ hasMore: true, nextBefore: 950 })
  })

  it('reports the highest raw id, skipped kinds included', async () => {
    const { service } = setup({ data: [group({ id: 40, type: 'mystery' }), group({ id: 5 })] })

    expect((await service.list({ limit: 20 })).maxId).toBe(40)
    expect((await setup({ data: [] }).service.list({ limit: 20 })).maxId).toBe(0)
  })

  it('returns the number the server marked', async () => {
    const { service } = setup()

    expect(await service.markAllRead(981)).toBe(1)
  })

  it('sends up_to_id for mark all', async () => {
    const { http, service } = setup()
    await service.markAllRead(981)
    await service.markAllRead()
    await service.markAllRead(0)

    expect(http.post).toHaveBeenNthCalledWith(
      1,
      '/notifications/read-all',
      { up_to_id: 981 },
      { signal: undefined },
    )
    expect(http.post).toHaveBeenNthCalledWith(2, '/notifications/read-all', undefined, {
      signal: undefined,
    })
    expect(http.post).toHaveBeenNthCalledWith(3, '/notifications/read-all', undefined, {
      signal: undefined,
    })
  })

  it('marks one read by id and refuses a bad id', async () => {
    const { http, service } = setup()
    await service.markRead(981)

    expect(http.post).toHaveBeenCalledWith('/notifications/981/read', undefined, {
      signal: undefined,
    })
    await expect(service.markRead(0)).rejects.toThrow(RangeError)
  })

  it('clamps the unread count to 0-100', async () => {
    expect(clampUnreadCount(250)).toBe(100)
    expect(clampUnreadCount(-3)).toBe(0)
    expect(clampUnreadCount(undefined)).toBe(0)
    expect(clampUnreadCount(7.9)).toBe(7)
    const { service } = setup()
    expect(await service.getUnreadCount()).toBe(7)
  })

  it('forwards the abort signal', async () => {
    const { http, service } = setup()
    const { signal } = new AbortController()
    await service.list({ limit: 20, signal })
    await service.getUnreadCount({ signal })

    expect(http.get).toHaveBeenNthCalledWith(1, '/notifications', { limit: 20 }, { signal })
    expect(http.get).toHaveBeenNthCalledWith(2, '/notifications/unread-count', undefined, {
      signal,
    })
  })
})

import { toPublicAuthorPath, toPublicPostPath } from '../../core'
import { NotificationsApi, notificationsApi } from './notifications.api'
import {
  NOTIFICATION_TYPES,
  type ApiNotificationActor,
  type ApiNotificationGroup,
  type NotificationActor,
  type NotificationItem,
  type NotificationPage,
  type NotificationPost,
  type NotificationType,
} from './notifications.types'

export const MAX_UNREAD_COUNT = 100

const isType = (value: unknown): value is NotificationType =>
  (NOTIFICATION_TYPES as readonly unknown[]).includes(value)

const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

/** A helper refusal (an id out of range) leaves the thing without a link instead of failing the list. */
const safeHref = (build: () => string): string | undefined => {
  try {
    return build()
  } catch {
    return undefined
  }
}

const mapActor = (actor: ApiNotificationActor): NotificationActor | null => {
  if (!isId(actor?.id)) return null
  const name = typeof actor.name === 'string' ? actor.name.trim() : ''
  const mapped: NotificationActor = { id: actor.id, name: name || 'Someone' }
  if (actor.avatar_url) mapped.avatarUrl = actor.avatar_url
  const href = safeHref(() => toPublicAuthorPath(actor.id, name))
  if (href) mapped.href = href

  return mapped
}

const mapPost = (group: ApiNotificationGroup): NotificationPost | null => {
  const post = group.post
  if (!post || !isId(post.id)) return null
  const href = safeHref(() => toPublicPostPath(post.id))
  if (!href) return null

  return { id: post.id, title: post.title?.trim() || 'Untitled', href }
}

/** Unknown types and malformed groups map to `null` and are skipped by the caller. */
export const mapNotificationGroup = (group: ApiNotificationGroup): NotificationItem | null => {
  if (!group || !isId(group.id) || !isType(group.type)) return null

  const actors = (group.actors ?? [])
    .map(mapActor)
    .filter((actor): actor is NotificationActor => actor !== null)
  const type = group.type

  return {
    id: group.id,
    memberIds: [group.id],
    unreadIds: group.read === true ? [] : [group.id],
    type,
    read: group.read === true,
    createdAt: group.created_at,
    actorCount: Math.max(
      actors.length,
      Number.isSafeInteger(group.actor_count) ? group.actor_count! : 0,
    ),
    actors,
    post: type === 'new_follower' ? null : mapPost(group),
    ...(type === 'post_comment' || type === 'comment_reply'
      ? { commentAnchor: '#comments' as const }
      : {}),
  }
}

export const clampUnreadCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_UNREAD_COUNT, Math.max(0, Math.trunc(value)))
    : 0

export class NotificationsService {
  constructor(private readonly api: NotificationsApi = notificationsApi) {}

  async list(options: {
    limit: number
    before?: number
    signal?: AbortSignal
  }): Promise<NotificationPage> {
    const response = await this.api.list(options)
    const items = (response?.data ?? [])
      .map(mapNotificationGroup)
      .filter((item): item is NotificationItem => item !== null)
    const pagination = response?.pagination
    const nextBefore = isId(pagination?.next_before) ? pagination!.next_before : undefined

    const maxId = (response?.data ?? []).reduce(
      (max, group) => (isId(group?.id) ? Math.max(max, group.id) : max),
      0,
    )

    return {
      items,
      maxId,
      hasMore: pagination?.has_more === true && nextBefore !== undefined,
      nextBefore,
    }
  }

  async getUnreadCount(options: { signal?: AbortSignal } = {}): Promise<number> {
    const response = await this.api.getUnreadCount(options)

    return clampUnreadCount(response?.data?.unread_count)
  }

  async markRead(id: number): Promise<void> {
    await this.api.markRead(id)
  }

  /** The number the server says it marked, when it says one. */
  async markAllRead(upToId?: number): Promise<number | undefined> {
    const response = await this.api.markAllRead(upToId)
    const marked = response?.data?.marked

    return typeof marked === 'number' && marked >= 0 ? marked : undefined
  }
}

export const notificationsService = new NotificationsService()

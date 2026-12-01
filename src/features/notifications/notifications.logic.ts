import type { NotificationActor, NotificationItem } from './notifications.types'

const utcDay = (iso: string): string | null => {
  const time = Date.parse(iso)

  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10)
}

/**
 * Display groups are one per type + post + day. The server already groups by type, post (or
 * replied-to comment) and day, so replies to different comments of one post, or a page boundary,
 * can still leave two items that read as one; they are shown as one. A post type whose post is gone
 * is never merged (there is nothing to say they are about the same post).
 */
const groupKey = (item: NotificationItem): string | null => {
  const day = utcDay(item.createdAt)
  if (day === null) return null
  if (item.type === 'new_follower') return `${item.type}:-:${day}`
  if (item.post === null) return null

  return `${item.type}:${item.post.id}:${day}`
}

const mergeInto = (base: NotificationItem, other: NotificationItem): NotificationItem => {
  const known = new Set(base.actors.map((actor) => actor.id))
  const added: NotificationActor[] = other.actors.filter((actor) => !known.has(actor.id))
  const actors = [...base.actors, ...added]

  const unreadIds = [...new Set([...base.unreadIds, ...other.unreadIds])].sort((a, b) => b - a)

  return {
    ...base,
    id: Math.max(base.id, other.id),
    memberIds: [...new Set([...base.memberIds, ...other.memberIds])].sort((a, b) => b - a),
    unreadIds,
    read: unreadIds.length === 0,
    actors,
    // Whether the two groups share actors is only known for the loaded few, so the larger count
    // is shown rather than a sum that may count one person twice.
    actorCount: Math.max(actors.length, base.actorCount, other.actorCount),
  }
}

/** Keeps the order of the first occurrence of each display group (newest first). */
export const dedupeDisplayGroups = (items: readonly NotificationItem[]): NotificationItem[] => {
  const result: NotificationItem[] = []
  const byKey = new Map<string, number>()

  for (const item of items) {
    const key = groupKey(item)
    const at = key === null ? undefined : byKey.get(key)
    if (key !== null && at !== undefined) {
      result[at] = mergeInto(result[at], item)
    } else {
      if (key !== null) byKey.set(key, result.length)
      result.push(item)
    }
  }

  return result
}

/** Unread member ids of an item, the ones an open must send. */
export const unreadMemberIds = (item: NotificationItem): number[] => item.unreadIds

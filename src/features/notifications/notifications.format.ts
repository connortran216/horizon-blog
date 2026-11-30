import type { NotificationItem } from './notifications.types'

const nameOf = (item: NotificationItem): string => item.actors[0]?.name ?? 'Someone'

/** "Minh", "Minh and 1 other", "Minh and 3 others". */
export const actorsLabel = (item: NotificationItem): string => {
  const others = Math.max(0, item.actorCount - 1)
  if (others === 0) return nameOf(item)

  return `${nameOf(item)} and ${others} ${others === 1 ? 'other' : 'others'}`
}

const UNAVAILABLE = 'a blog that is no longer available'

/** The words after the actors and before the title. */
const verbOf = (item: NotificationItem): string => {
  switch (item.type) {
    case 'post_published':
      return 'published'
    case 'post_comment':
      return 'commented on'
    case 'comment_reply':
      return 'replied to your comment on'
    case 'new_follower':
      return 'followed you'
  }
}

export interface NotificationSentence {
  actors: string
  verb: string
  /** The post title, or the unavailable-blog phrase; absent for a new follower. */
  target?: string
  /** `true` when the target is the unavailable-blog phrase rather than a title. */
  unavailable: boolean
}

export const notificationSentence = (item: NotificationItem): NotificationSentence => {
  if (item.type === 'new_follower') {
    return { actors: actorsLabel(item), verb: verbOf(item), unavailable: false }
  }
  if (item.post === null) {
    return { actors: actorsLabel(item), verb: verbOf(item), target: UNAVAILABLE, unavailable: true }
  }

  return {
    actors: actorsLabel(item),
    verb: verbOf(item),
    target: item.post.title,
    unavailable: false,
  }
}

/** The whole sentence as plain text (accessible names and tests). */
export const sentenceText = (item: NotificationItem): string => {
  const { actors, verb, target } = notificationSentence(item)

  return [actors, verb, target].filter(Boolean).join(' ')
}

const UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** "5 minutes ago", "yesterday"; the absolute date stays in `<time dateTime>`. */
export const relativeTime = (iso: string, now: number = Date.now()): string => {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return ''
  const seconds = Math.round((time - now) / 1000)
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'

  for (const [unit, size] of UNITS) {
    if (abs >= size) return formatter.format(Math.trunc(seconds / size), unit)
  }

  return formatter.format(Math.trunc(seconds / 60) || -1, 'minute')
}

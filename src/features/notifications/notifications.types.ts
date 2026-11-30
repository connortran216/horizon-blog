export const NOTIFICATION_TYPES = [
  'post_published',
  'new_follower',
  'post_comment',
  'comment_reply',
] as const

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

export interface ApiNotificationActor {
  id: number
  name?: string
  avatar_url?: string
}

export interface ApiNotificationGroup {
  id: number
  type: string
  read: boolean
  created_at: string
  actor_count?: number
  actors?: ApiNotificationActor[]
  post?: { id: number; title?: string } | null
  comment?: { id: number; parent_id?: number } | null
}

export interface ApiNotificationList {
  data?: ApiNotificationGroup[]
  pagination?: { limit?: number; has_more?: boolean; next_before?: number }
}

export interface ApiUnreadCount {
  data?: { unread_count?: number }
}

export interface ApiMarkRead {
  data?: { marked?: number }
}

export interface NotificationActor {
  id: number
  name: string
  avatarUrl?: string
  /** Absent when the shared helper refuses the id. */
  href?: string
}

export interface NotificationPost {
  id: number
  title: string
  href: string
}

export interface NotificationItem {
  /** The newest group id: the key and the pagination cursor. */
  id: number
  /** Every group id shown by this item (more than one when display groups were merged). */
  memberIds: number[]
  /** The member ids still unread: what an open must mark and the count must drop by. */
  unreadIds: number[]
  type: NotificationType
  read: boolean
  createdAt: string
  actorCount: number
  actors: NotificationActor[]
  /** `null` for a post type whose post is gone; `null` for a new follower too. */
  post: NotificationPost | null
  commentAnchor?: '#comments'
}

export interface NotificationPage {
  items: NotificationItem[]
  hasMore: boolean
  nextBefore?: number
  /** The highest group id in the raw response, unknown types included; 0 when there is none. */
  maxId: number
}

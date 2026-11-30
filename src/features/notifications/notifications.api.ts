import { apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'
import type { ApiMarkRead, ApiNotificationList, ApiUnreadCount } from './notifications.types'

export interface NotificationsHttpClient {
  get<T>(
    endpoint: string,
    params?: Record<string, unknown>,
    options?: ApiRequestOptions,
  ): Promise<T>
  post<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

export interface NotificationRequestOptions {
  signal?: AbortSignal
}

export interface ListNotificationsOptions extends NotificationRequestOptions {
  limit: number
  before?: number
}

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

export class NotificationsApi {
  constructor(private readonly http: NotificationsHttpClient = apiService) {}

  list({ limit, before, signal }: ListNotificationsOptions) {
    const params: Record<string, unknown> = { limit }
    if (before !== undefined) params.before = before

    return this.http.get<ApiNotificationList>('/notifications', params, { signal })
  }

  getUnreadCount({ signal }: NotificationRequestOptions = {}) {
    return this.http.get<ApiUnreadCount>('/notifications/unread-count', undefined, { signal })
  }

  markRead(id: number, { signal }: NotificationRequestOptions = {}) {
    if (!isPositiveInteger(id)) throw new RangeError('A notification id is a positive integer')

    return this.http.post<ApiMarkRead>(`/notifications/${id}/read`, undefined, { signal })
  }

  /** `up_to_id` is sent only when it is a positive integer; without it everything is marked. */
  markAllRead(upToId?: number, { signal }: NotificationRequestOptions = {}) {
    const body = isPositiveInteger(upToId) ? { up_to_id: upToId } : undefined

    return this.http.post<ApiMarkRead>('/notifications/read-all', body, { signal })
  }
}

export const notificationsApi = new NotificationsApi()

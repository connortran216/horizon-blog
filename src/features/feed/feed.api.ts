import { apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'
import { parseLanguagePriority } from '../../core/utils/language-priority'
import type { ApiFeedResponse, FeedKind, FeedRequestOptions } from './feed.types'

export interface FeedHttpClient {
  get<T>(
    endpoint: string,
    params?: Record<string, unknown>,
    options?: ApiRequestOptions,
  ): Promise<T>
}

/**
 * The personal lists. Both routes need a signed-in reader (a guest gets 401), so the request keeps
 * the default `required` auth mode. `language_priority` is always sent, `both` included: on a feed,
 * leaving it out means the account's saved preference, which can differ from what the header shows.
 */
export class FeedApi {
  constructor(private readonly http: FeedHttpClient = apiService) {}

  getFeed(kind: FeedKind, { page, limit, languagePriority, signal }: FeedRequestOptions) {
    return this.http.get<ApiFeedResponse>(
      `/feed/${kind}`,
      { page, limit, language_priority: parseLanguagePriority(languagePriority) },
      { signal },
    )
  }
}

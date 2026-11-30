import { mapApiPostSummaryToBlogSummary } from '../../core/utils/blog-mapping.utils'
import { parseLanguagePriority } from '../../core/utils/language-priority'
import { FeedApi } from './feed.api'
import type { FeedKind, FeedPage, FeedRequestOptions } from './feed.types'

export class FeedService {
  constructor(private readonly api: FeedApi = new FeedApi()) {}

  async getFeed(kind: FeedKind, options: FeedRequestOptions): Promise<FeedPage> {
    const response = await this.api.getFeed(kind, options)

    return {
      posts: (response.data ?? []).map(mapApiPostSummaryToBlogSummary),
      page: response.page,
      limit: response.limit,
      total: response.total,
      languagePriority: parseLanguagePriority(response.language_priority),
      feed: kind,
      personalized: typeof response.personalized === 'boolean' ? response.personalized : undefined,
      hasFollows: typeof response.has_follows === 'boolean' ? response.has_follows : undefined,
    }
  }
}

let singleton: FeedService | undefined

export const getFeedService = (): FeedService => {
  singleton ??= new FeedService()
  return singleton
}

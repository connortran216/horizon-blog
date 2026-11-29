import { toPublicAuthorPath, toPublicTopicPath } from '../../core'
import { mapApiPostSummaryToBlogSummary } from '../../core/utils/blog-mapping.utils'
import { SearchApi, type SearchRequestOptions } from './search.api'
import type { ApiSearchResponse, SearchAuthor, SearchTopic, SiteSearchResult } from './search.types'

/** A link the shared helpers refuse (an id past the database range, a non-slug) leaves the row out. */
const tryHref = (build: () => string): string | undefined => {
  try {
    return build()
  } catch {
    return undefined
  }
}

const mapAuthors = (authors: ApiSearchResponse['authors'] = []): SearchAuthor[] =>
  authors.flatMap((author) => {
    const href = tryHref(() => toPublicAuthorPath(author.id, author.name))
    return href
      ? [
          {
            id: author.id,
            name: author.name,
            avatarUrl: author.avatar_url || undefined,
            postCount: author.post_count,
            href,
          },
        ]
      : []
  })

const mapTopics = (topics: ApiSearchResponse['topics'] = []): SearchTopic[] =>
  topics.flatMap((topic) => {
    const href = tryHref(() => toPublicTopicPath(topic.slug))
    return href ? [{ slug: topic.slug, name: topic.name, postCount: topic.post_count, href }] : []
  })

export class SearchService {
  constructor(private readonly api: SearchApi = new SearchApi()) {}

  async search(q: string, options: SearchRequestOptions = {}): Promise<SiteSearchResult> {
    const response = await this.api.search(q, options)

    return {
      posts: (response.posts?.data ?? []).map(mapApiPostSummaryToBlogSummary),
      postTotal: response.posts?.total ?? 0,
      authors: mapAuthors(response.authors),
      topics: mapTopics(response.topics),
    }
  }
}

let singleton: SearchService | undefined

export const getSearchService = (): SearchService => {
  singleton ??= new SearchService()
  return singleton
}

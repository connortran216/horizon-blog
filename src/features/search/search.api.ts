import { apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'
import { languagePriorityParam, type LanguagePriority } from '../../core/utils/language-priority'
import type { ApiSearchResponse } from './search.types'

/** The most results a group shows; the "See all" link covers the rest of the blogs. */
export const SEARCH_LIMIT = 5

const PUBLIC_SEARCH_AUTH: ApiRequestOptions = {
  authMode: 'optional',
  allowGuestFallback: true,
}

export interface SearchHttpClient {
  get<T>(
    endpoint: string,
    params?: Record<string, unknown>,
    options?: ApiRequestOptions,
  ): Promise<T>
}

export interface SearchRequestOptions {
  languagePriority?: LanguagePriority
  signal?: AbortSignal
}

export class SearchApi {
  constructor(private readonly http: SearchHttpClient = apiService) {}

  search(q: string, { languagePriority, signal }: SearchRequestOptions = {}) {
    return this.http.get<Partial<ApiSearchResponse>>(
      '/search',
      { q, limit: SEARCH_LIMIT, language_priority: languagePriorityParam(languagePriority) },
      { ...PUBLIC_SEARCH_AUTH, signal },
    )
  }
}

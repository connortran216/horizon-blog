import { ApiError, apiService } from '../../../core/services/api.service'
import type { ApiRequestOptions } from '../../../core/types/auth.types'
import type { ApiSuggestions } from './suggestions.types'

/** The backend allows its AI call up to 20 s; the default 10 s deadline would cut it short. */
export const SUGGESTIONS_TIMEOUT_MS = 25_000

export const SUGGESTIONS_FAILED_MESSAGE = 'Could not get suggestions, please try again'

interface SuggestionsHttpClient {
  post<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

const malformed = () => new ApiError(SUGGESTIONS_FAILED_MESSAGE, 502)

/** A body that is not the documented shape is a failed suggestion, never partial output. */
const readSuggestions = (response: unknown): ApiSuggestions => {
  const data = (response as { data?: Record<string, unknown> } | undefined)?.data
  if (!data || !Array.isArray(data.tags)) throw malformed()

  const tags = data.tags.map((tag: unknown) => {
    const { name, existing } = (tag ?? {}) as Record<string, unknown>
    if (typeof name !== 'string') throw malformed()

    return { name, existing: existing === true }
  })
  const description = data.description ?? null
  if (description !== null && typeof description !== 'string') throw malformed()

  return { tags, description }
}

/**
 * Ask for tags and a description of the saved post. Nothing but the post id is sent: no body,
 * and the post is read on the server.
 */
export const requestSuggestions = async (
  postId: number,
  { signal }: { signal?: AbortSignal } = {},
  http: SuggestionsHttpClient = apiService,
): Promise<ApiSuggestions> => {
  if (!Number.isSafeInteger(postId) || postId <= 0) {
    throw new RangeError('A suggestions request needs a positive integer post id')
  }

  return readSuggestions(
    await http.post<unknown>(`/posts/${postId}/suggestions`, undefined, {
      signal,
      timeoutMs: SUGGESTIONS_TIMEOUT_MS,
    }),
  )
}

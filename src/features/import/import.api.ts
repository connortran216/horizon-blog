import { ApiError, apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'
import { IMPORT_URL_TIMEOUT_MS } from './import.logic'
import type { ApiImportImage, ApiImportResult } from './import.types'

interface ImportHttpClient {
  post<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

export interface ImportRequestOptions {
  signal?: AbortSignal
}

const MALFORMED_MESSAGE = 'The import answered with something unexpected'

const malformed = () => new ApiError(MALFORMED_MESSAGE, 502)

const readImage = (value: unknown): ApiImportImage => {
  const image = (value ?? {}) as Record<string, unknown>
  if (typeof image.source_url !== 'string') throw malformed()
  if (image.status !== 'imported' && image.status !== 'skipped') throw malformed()

  return {
    source_url: image.source_url,
    status: image.status,
    reason: typeof image.reason === 'string' ? image.reason : null,
    media_id: typeof image.media_id === 'number' ? image.media_id : null,
  }
}

/** A body that is not the documented shape is a failed import, never a half-read draft. */
const readResult = (response: unknown): ApiImportResult => {
  const data = (response as { data?: Record<string, unknown> } | undefined)?.data
  const post = data?.post as ApiImportResult['post'] | undefined
  if (!post || !Number.isSafeInteger(post.id) || post.id <= 0) throw malformed()
  if (!Array.isArray(data?.images)) throw malformed()

  return { post, images: data.images.map(readImage) }
}

/**
 * Import a page by its address. The server fetches it for up to 25 s, so the deadline is longer
 * than the default. Never retried: it is a POST that creates a draft and spends a rate-limit token.
 */
export const importFromUrl = async (
  url: string,
  { signal }: ImportRequestOptions = {},
  http: ImportHttpClient = apiService,
): Promise<ApiImportResult> =>
  readResult(
    await http.post<unknown>(
      '/posts/import/url',
      { url: url.trim() },
      { signal, timeoutMs: IMPORT_URL_TIMEOUT_MS },
    ),
  )

/**
 * Import a Markdown file. `original_url` goes along only when given. A body of `FormData` gets the
 * upload deadline from the HTTP client.
 */
export const importFromMarkdown = async (
  file: File,
  originalUrl: string,
  { signal }: ImportRequestOptions = {},
  http: ImportHttpClient = apiService,
): Promise<ApiImportResult> => {
  const body = new FormData()
  body.append('file', file, file.name)
  const original = originalUrl.trim()
  if (original.length > 0) body.append('original_url', original)

  return readResult(await http.post<unknown>('/posts/import/markdown', body, { signal }))
}

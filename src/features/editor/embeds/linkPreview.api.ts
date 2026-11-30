import { apiService } from '../../../core/services/api.service'
import type { ApiRequestOptions } from '../../../core/types/auth.types'

/** The response's `data`, exactly as the backend documents it. Every field is plain text. */
export interface LinkPreviewData {
  url: string
  title: string | null
  description: string | null
  image_url: string | null
  site_name: string
}

interface ApiLinkPreviewResponse {
  data?: Partial<Record<keyof LinkPreviewData, unknown>>
}

export interface LinkPreviewHttpClient {
  post<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

export interface LinkPreviewRequestOptions {
  signal?: AbortSignal
}

const nullableText = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const readPreview = (response: ApiLinkPreviewResponse | undefined): LinkPreviewData => {
  const data = response?.data

  if (!data || typeof data.url !== 'string' || typeof data.site_name !== 'string') {
    throw new Error('Unexpected link preview response')
  }

  for (const key of ['title', 'description', 'image_url'] as const) {
    const value = data[key]

    if (value !== undefined && value !== null && typeof value !== 'string') {
      throw new Error('Unexpected link preview response')
    }
  }

  return {
    url: data.url,
    title: nullableText(data.title),
    description: nullableText(data.description),
    image_url: nullableText(data.image_url),
    site_name: data.site_name,
  }
}

export class LinkPreviewApi {
  constructor(private readonly http: LinkPreviewHttpClient = apiService) {}

  async preview(url: string, { signal }: LinkPreviewRequestOptions = {}): Promise<LinkPreviewData> {
    return readPreview(
      await this.http.post<ApiLinkPreviewResponse>('/link-previews', { url }, { signal }),
    )
  }
}

const defaultApi = new LinkPreviewApi()

export const fetchLinkPreview = (
  url: string,
  options: LinkPreviewRequestOptions = {},
): Promise<LinkPreviewData> => defaultApi.preview(url, options)

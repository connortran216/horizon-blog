import { apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'

export interface PostCover {
  postId: number
  /** Null while the first image of the post is the cover. */
  coverMediaId: number | null
  coverImage: string
}

interface CoverHttpClient {
  put<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

interface ApiCoverResponse {
  data?: { post_id?: unknown; cover_media_id?: unknown; cover_image?: unknown }
}

/** The backend's post and media ids are positive integers. */
export const isCoverId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

/**
 * Choose one of the post's own images as its cover, or reset to the first image with `null`.
 * The `media_id` key is always sent: a missing key is a 400, `null` is the reset.
 */
export const setPostCover = async (
  postId: number,
  mediaId: number | null,
  { signal }: { signal?: AbortSignal } = {},
  http: CoverHttpClient = apiService,
): Promise<PostCover> => {
  if (!isCoverId(postId) || (mediaId !== null && !isCoverId(mediaId))) {
    throw new RangeError('A cover request needs positive integer ids')
  }
  const response = await http.put<ApiCoverResponse>(
    `/posts/${postId}/cover`,
    { media_id: mediaId },
    { signal },
  )
  const data = response?.data
  const coverMediaId = data?.cover_media_id ?? null
  if (
    !data ||
    !isCoverId(data.post_id) ||
    (coverMediaId !== null && !isCoverId(coverMediaId)) ||
    (data.cover_image !== undefined && typeof data.cover_image !== 'string')
  ) {
    throw new Error('Unexpected cover response')
  }

  return {
    postId: data.post_id,
    coverMediaId,
    coverImage: typeof data.cover_image === 'string' ? data.cover_image : '',
  }
}

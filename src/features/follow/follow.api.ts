import { apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'
import type { ApiFollowResponse, ApiFollowState } from './follow.types'

/** The backend's user id is a 32-bit integer; anything else is refused before a request. */
export const isFollowableId = (id: unknown): id is number =>
  typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2_147_483_647

export interface FollowHttpClient {
  get<T>(
    endpoint: string,
    params?: Record<string, unknown>,
    options?: ApiRequestOptions,
  ): Promise<T>
  post<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
  delete<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

export interface FollowRequestOptions {
  signal?: AbortSignal
}

const pathFor = (id: number): string => {
  if (!isFollowableId(id)) {
    throw new RangeError('A follow request needs a positive 32-bit user id')
  }

  return `/users/${id}/follow`
}

const readState = (response: ApiFollowResponse | undefined): ApiFollowState => {
  const data = response?.data
  if (
    !data ||
    typeof data.following !== 'boolean' ||
    !Number.isSafeInteger(data.follower_count) ||
    data.follower_count < 0
  ) {
    throw new Error('Unexpected follow response')
  }

  return data
}

export class FollowApi {
  constructor(private readonly http: FollowHttpClient = apiService) {}

  async getFollowState(id: number, { signal }: FollowRequestOptions = {}): Promise<ApiFollowState> {
    return readState(await this.http.get<ApiFollowResponse>(pathFor(id), undefined, { signal }))
  }

  async follow(id: number, { signal }: FollowRequestOptions = {}): Promise<ApiFollowState> {
    return readState(await this.http.post<ApiFollowResponse>(pathFor(id), undefined, { signal }))
  }

  async unfollow(id: number, { signal }: FollowRequestOptions = {}): Promise<ApiFollowState> {
    return readState(await this.http.delete<ApiFollowResponse>(pathFor(id), undefined, { signal }))
  }
}

export const followApi = new FollowApi()

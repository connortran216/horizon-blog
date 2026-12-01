/** What `GET`/`POST`/`DELETE /users/{id}/follow` answer inside `data`. */
export interface ApiFollowState {
  user_id: number
  following: boolean
  follower_count: number
}

export interface ApiFollowResponse {
  data: ApiFollowState
}

/** What a reader sees for one author. `followerCount` is absent until some source knows it. */
export interface FollowState {
  following: boolean
  followerCount?: number
}

export type FollowFailureKind = 'rate-limited' | 'gone' | 'forbidden' | 'signed-out' | 'error'

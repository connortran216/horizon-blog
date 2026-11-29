/** A visible topic as `GET /topics` lists it. */
export interface PublicTopic {
  id: number
  slug: string
  name: string
  description: string
  postCount: number
}

export interface PublicTopicAuthor {
  id: number
  name: string
  avatarUrl?: string
  postCount: number
}

/** One topic as `GET /topics/{slug}` answers, hidden topics included. */
export interface PublicTopicDetail extends PublicTopic {
  hidden: boolean
  topAuthors: PublicTopicAuthor[]
}

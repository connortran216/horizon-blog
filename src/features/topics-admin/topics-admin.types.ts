export interface AdminTopic {
  id: number
  slug: string
  name: string
  description: string
  hidden: boolean
  post_count: number
  created_at: string
  updated_at: string
}

export interface AdminTopicList {
  data: AdminTopic[]
}

export interface AdminTopicMutation {
  data: AdminTopic
  message: string
}

export interface CreateTopicInput {
  name: string
  description: string
  slug?: string
}

export interface UpdateTopicInput {
  name?: string
  description?: string
  hidden?: boolean
}

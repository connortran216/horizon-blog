import { TopicsAdminApi } from './topics-admin.api'
import {
  AdminTopicList,
  AdminTopicMutation,
  CreateTopicInput,
  UpdateTopicInput,
} from './topics-admin.types'

export class TopicsAdminService {
  constructor(private readonly api: TopicsAdminApi = new TopicsAdminApi()) {}

  listTopics(): Promise<AdminTopicList> {
    return this.api.listTopics()
  }

  createTopic(input: CreateTopicInput): Promise<AdminTopicMutation> {
    return this.api.createTopic(input)
  }

  updateTopic(id: number, patch: UpdateTopicInput): Promise<AdminTopicMutation> {
    return this.api.updateTopic(id, patch)
  }
}

let singleton: TopicsAdminService | undefined

export const getTopicsAdminService = (): TopicsAdminService => {
  singleton ??= new TopicsAdminService()
  return singleton
}

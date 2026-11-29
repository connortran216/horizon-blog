import { apiService } from '../../core/services/api.service'
import {
  AdminTopicList,
  AdminTopicMutation,
  CreateTopicInput,
  UpdateTopicInput,
} from './topics-admin.types'

export class TopicsAdminApi {
  listTopics(): Promise<AdminTopicList> {
    return apiService.get<AdminTopicList>('/admin/topics')
  }

  createTopic(input: CreateTopicInput): Promise<AdminTopicMutation> {
    const { slug, ...rest } = input
    const body = slug ? { ...rest, slug } : rest
    return apiService.post<AdminTopicMutation>('/admin/topics', body)
  }

  updateTopic(id: number, patch: UpdateTopicInput): Promise<AdminTopicMutation> {
    return apiService.patch<AdminTopicMutation>(`/admin/topics/${id}`, patch)
  }
}

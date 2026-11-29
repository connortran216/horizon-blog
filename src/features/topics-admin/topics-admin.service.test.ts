import { describe, expect, it, vi } from 'vitest'
import { apiService } from '../../core/services/api.service'
import { TopicsAdminApi } from './topics-admin.api'
import { TopicsAdminService } from './topics-admin.service'

const response = { data: [], message: 'ok' }

const setup = () => {
  const get = vi.spyOn(apiService, 'get').mockResolvedValue({ data: [] })
  const post = vi.spyOn(apiService, 'post').mockResolvedValue(response)
  const patch = vi.spyOn(apiService, 'patch').mockResolvedValue(response)
  return { get, post, patch, service: new TopicsAdminService(new TopicsAdminApi()) }
}

describe('TopicsAdminService', () => {
  it('lists from /admin/topics', async () => {
    const { get, service } = setup()
    await service.listTopics()
    expect(get).toHaveBeenCalledWith('/admin/topics')
  })

  it('creates without slug when it is empty', async () => {
    const { post, service } = setup()
    await service.createTopic({ name: 'Data', description: 'About data.', slug: '' })
    expect(post).toHaveBeenCalledWith('/admin/topics', { name: 'Data', description: 'About data.' })
  })

  it('creates with a slug when one is given', async () => {
    const { post, service } = setup()
    await service.createTopic({ name: 'Data', description: 'About data.', slug: 'data-eng' })
    expect(post).toHaveBeenCalledWith('/admin/topics', {
      name: 'Data',
      description: 'About data.',
      slug: 'data-eng',
    })
  })

  it('patches only the given fields', async () => {
    const { patch, service } = setup()
    await service.updateTopic(9, { hidden: true })
    expect(patch).toHaveBeenCalledWith('/admin/topics/9', { hidden: true })
  })
})

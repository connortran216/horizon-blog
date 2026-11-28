import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiService } from '../services/api.service'
import { ApiListPostSummariesResponse } from '../types/blog-service.types'
import { ApiBlogRepository } from './blog.repository'

const emptyPage: ApiListPostSummariesResponse = { data: [], page: 1, limit: 6, total: 0 }

const optionalAuth = { authMode: 'optional', allowGuestFallback: true }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('getPublishedPostSummaries filters', () => {
  it('passes user_id to /posts/summaries', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(emptyPage)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    await repository.getPublishedPostSummaries({ userId: '7', page: 2, limit: 6 })

    expect(get).toHaveBeenCalledWith(
      '/posts/summaries',
      { page: 2, limit: 6, status: 'published', user_id: '7' },
      optionalAuth,
    )
  })

  it('passes tags as a comma list', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(emptyPage)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    await repository.getPublishedPostSummaries({ tags: ['api', 'go'], page: 1, limit: 6 })

    expect(get).toHaveBeenCalledWith(
      '/posts/summaries',
      { page: 1, limit: 6, status: 'published', tags: 'api,go' },
      optionalAuth,
    )
  })

  it('sends neither when absent', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(emptyPage)
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    await repository.getPublishedPostSummaries({ page: 1, limit: 6 })

    const params = get.mock.calls[0][1] as Record<string, unknown>
    expect(params).not.toHaveProperty('user_id')
    expect(params).not.toHaveProperty('tags')
  })
})

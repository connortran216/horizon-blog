import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiService } from '../services/api.service'
import { ApiBlogRepository } from './blog.repository'

afterEach(() => {
  vi.restoreAllMocks()
})

const listing = (coverMediaId: number | null) => ({
  data: [
    { id: 5, title: 'T', content_markdown: 'x', status: 'draft', cover_media_id: coverMediaId },
  ],
  page: 1,
  limit: 50,
  total: 1,
})

describe('current user post cache', () => {
  it('serves the owner copy from the cache until it is invalidated', async () => {
    const get = vi
      .spyOn(apiService, 'get')
      .mockResolvedValueOnce(listing(null))
      .mockResolvedValueOnce(listing(9))
    const repository = new ApiBlogRepository({ cache: { enabled: true, ttl: 60_000 } })

    await repository.getCurrentUserPostById('5')
    expect((await repository.getCurrentUserPostById('5')).data?.cover_media_id ?? null).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)

    repository.invalidateCurrentUserPost('5')

    expect((await repository.getCurrentUserPostById('5')).data?.cover_media_id).toBe(9)
    expect(get).toHaveBeenCalledTimes(2)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiService } from '../services/api.service'
import { ApiBlogRepository } from './blog.repository'

afterEach(() => {
  vi.restoreAllMocks()
})

const profile = (extra: Record<string, unknown> = {}) => ({
  data: { id: 7, name: 'Writer', ...extra },
})

describe('public author profile follower count', () => {
  it('maps follower_count', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue(profile({ follower_count: 1204 }))
    const repository = new ApiBlogRepository({ cache: { enabled: false } })

    const result = await repository.getPublicAuthorProfile('7')

    expect(result.data?.follower_count).toBe(1204)
  })

  it('drops a negative or fractional follower_count', async () => {
    const repository = new ApiBlogRepository({ cache: { enabled: false } })
    const get = vi.spyOn(apiService, 'get')

    get.mockResolvedValueOnce(profile({ follower_count: -1 }))
    expect((await repository.getPublicAuthorProfile('7')).data?.follower_count).toBeUndefined()

    get.mockResolvedValueOnce(profile({ follower_count: 2.5 }))
    expect((await repository.getPublicAuthorProfile('7')).data?.follower_count).toBeUndefined()

    get.mockResolvedValueOnce(profile())
    expect((await repository.getPublicAuthorProfile('7')).data?.follower_count).toBeUndefined()
  })

  it('invalidates the cached public profile', async () => {
    const get = vi
      .spyOn(apiService, 'get')
      .mockResolvedValueOnce(profile({ follower_count: 1 }))
      .mockResolvedValueOnce(profile({ follower_count: 2 }))
    const repository = new ApiBlogRepository({ cache: { enabled: true, ttl: 60_000 } })

    await repository.getPublicAuthorProfile('7')
    expect((await repository.getPublicAuthorProfile('7')).data?.follower_count).toBe(1)
    expect(get).toHaveBeenCalledTimes(1)

    repository.invalidatePublicAuthorProfile('7')

    expect((await repository.getPublicAuthorProfile('7')).data?.follower_count).toBe(2)
    expect(get).toHaveBeenCalledTimes(2)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiBlogRepository } from '../repositories/blog.repository'
import { ApiError, apiService } from './api.service'
import { BlogService } from './blog.service'

afterEach(() => {
  vi.restoreAllMocks()
})

const summariesResponse = { data: [], page: 2, limit: 10, total: 25 }

describe('getPublishedTagPosts', () => {
  it('asks /posts/summaries for one tag', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(summariesResponse as never)

    const page = await new BlogService(new ApiBlogRepository()).getPublishedTagPosts('c++', 2, 10)

    expect(get).toHaveBeenCalledTimes(1)
    expect(get.mock.calls[0][0]).toBe('/posts/summaries')
    expect(get.mock.calls[0][1]).toMatchObject({
      tags: 'c++',
      page: 2,
      limit: 10,
      status: 'published',
    })
    expect(page).toMatchObject({ page: 2, limit: 10, total: 25 })
  })

  it('does not call /search/posts', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(summariesResponse as never)

    await new BlogService(new ApiBlogRepository()).getPublishedTagPosts('react', 1, 10)

    expect(get.mock.calls.map((call) => call[0])).not.toContain('/search/posts')
  })

  it('keeps the status code when the request fails', async () => {
    vi.spyOn(apiService, 'get').mockRejectedValue(new ApiError('nope', 500))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(
      new BlogService(new ApiBlogRepository()).getPublishedTagPosts('react', 1, 10),
    ).rejects.toMatchObject({ status: 500 })
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiBlogRepository } from '../repositories/blog.repository'
import { ApiError, apiService } from './api.service'
import { BlogService } from './blog.service'

afterEach(() => {
  vi.restoreAllMocks()
})

const summariesResponse = { data: [], page: 2, limit: 10, total: 25 }

describe('getPublishedTopicPosts', () => {
  it('asks /posts/summaries for one topic', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(summariesResponse as never)

    const page = await new BlogService(new ApiBlogRepository()).getPublishedTopicPosts(
      'engineering',
      2,
      10,
    )

    expect(get).toHaveBeenCalledTimes(1)
    expect(get.mock.calls[0][0]).toBe('/posts/summaries')
    expect(get.mock.calls[0][1]).toMatchObject({
      topic: 'engineering',
      page: 2,
      limit: 10,
      status: 'published',
    })
    expect(page).toMatchObject({ page: 2, limit: 10, total: 25 })
  })

  it('does not call /search/posts', async () => {
    const get = vi.spyOn(apiService, 'get').mockResolvedValue(summariesResponse as never)

    await new BlogService(new ApiBlogRepository()).getPublishedTopicPosts('ai', 1, 10)

    expect(get.mock.calls.map((call) => call[0])).not.toContain('/search/posts')
  })

  it('refuses a non-slug instead of asking for the whole archive', async () => {
    const get = vi.spyOn(apiService, 'get')

    await expect(
      new BlogService(new ApiBlogRepository()).getPublishedTopicPosts('', 1, 10),
    ).rejects.toBeInstanceOf(RangeError)
    expect(get).not.toHaveBeenCalled()
  })
})

describe('getPublicTopic', () => {
  it('keeps the 404 of an unknown topic', async () => {
    vi.spyOn(apiService, 'get').mockRejectedValue(new ApiError('Topic not found', 404))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(
      new BlogService(new ApiBlogRepository()).getPublicTopic('nope'),
    ).rejects.toMatchObject({ status: 404 })
  })
})

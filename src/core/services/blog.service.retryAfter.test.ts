import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiBlogRepository } from '../repositories/blog.repository'
import { ApiError, apiService } from './api.service'
import { BlogService } from './blog.service'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('draft saves keep Retry-After', () => {
  it('rethrows a 429 from updateDraft with retryAfterMs', async () => {
    vi.spyOn(apiService, 'put').mockRejectedValue(new ApiError('slow down', 429, 4000))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const service = new BlogService(new ApiBlogRepository({ cache: { enabled: false } }))

    const failure = await service
      .updateDraft('5', { title: 'T', content_markdown: 'x' })
      .catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(ApiError)
    expect(failure).toMatchObject({ status: 429, retryAfterMs: 4000 })
  })
})

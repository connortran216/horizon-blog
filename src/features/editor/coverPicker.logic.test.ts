import { describe, expect, it } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import {
  coverCandidates,
  coverErrorText,
  coverRateLimitText,
  hasExternalImages,
} from './coverPicker.logic'

describe('coverCandidates', () => {
  it('lists media tokens in order without duplicates', () => {
    const markdown = [
      '![a](media://8 "The harbour")',
      'text',
      '![b](media://3)',
      '![again](media://8)',
      '![odd](media://abc)',
    ].join('\n\n')

    expect(coverCandidates(markdown, null)).toEqual([
      { mediaId: 8, index: 1, caption: 'The harbour', stale: false },
      { mediaId: 3, index: 2, stale: false },
    ])
  })

  it('puts a stale current cover first', () => {
    const list = coverCandidates('![b](media://3)', 99)

    expect(list).toEqual([
      { mediaId: 99, index: 0, stale: true },
      { mediaId: 3, index: 1, stale: false },
    ])
    expect(coverCandidates('![b](media://3)', 3)).toHaveLength(1)
  })

  it('skips external image urls and reports them', () => {
    const markdown = '![x](https://cdn.example.com/a.png)\n\n<img src="//e.test/b.png">'

    expect(coverCandidates(markdown, null)).toEqual([])
    expect(hasExternalImages(markdown)).toBe(true)
    expect(hasExternalImages('![x](media://4)')).toBe(false)
    expect(hasExternalImages('no images')).toBe(false)
  })
})

describe('coverErrorText', () => {
  it('maps each error to its sentence', () => {
    expect(coverErrorText(new ApiError('Media not found', 404))).toEqual({
      kind: 'media-missing',
      message: 'That image is no longer in this post.',
    })
    expect(coverErrorText(new ApiError('Post not found', 404)).kind).toBe('post-missing')
    expect(coverErrorText(new ApiError('Something else', 404))).toEqual({
      kind: 'failed',
      message: 'Cover could not be saved.',
    })
    expect(coverErrorText(new ApiError('media_id is required', 400)).message).toBe(
      'Cover could not be saved.',
    )
    expect(coverErrorText(new ApiError('Forbidden', 403)).message).toBe(
      "You can't change this post's cover.",
    )
    expect(coverErrorText(new ApiError('slow down', 429, 7000))).toEqual({
      kind: 'rate-limited',
      message: 'Too many changes at once. Try again in 7 seconds.',
      waitMs: 7000,
    })
    expect(coverErrorText(new ApiError('timeout', 0)).kind).toBe('offline')
    expect(coverErrorText(new TypeError('Failed to fetch')).kind).toBe('offline')
    expect(coverRateLimitText(1000)).toBe('Too many changes at once. Try again in 1 second.')
  })

  it('caps the Retry-After wait and defaults it when absent', () => {
    expect(coverErrorText(new ApiError('x', 429, 900_000)).waitMs).toBe(60_000)
    expect(coverErrorText(new ApiError('x', 429)).waitMs).toBe(3000)
  })
})

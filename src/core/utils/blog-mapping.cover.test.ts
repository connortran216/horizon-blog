import { describe, expect, it } from 'vitest'

import type { PublicPostRecord } from '../types/blog.types'
import { coverReferenceFor, mapApiPostToSummary } from './blog-mapping.utils'

const markdown = '![first](media://3)\n\nBody'

const record = (cover?: number | null): PublicPostRecord => ({
  id: 9,
  title: 'A post',
  content_markdown: markdown,
  content_json: '{}',
  status: 'draft',
  user_id: 1,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
  cover_media_id: cover,
})

describe('coverReferenceFor', () => {
  it('uses media://{cover_media_id} when set', () => {
    expect(coverReferenceFor({ cover_media_id: 7, content_markdown: markdown })).toBe('media://7')
    expect(mapApiPostToSummary(record(7)).featuredImage).toBe('media://7')
  })

  it('falls back to the first image when null', () => {
    expect(coverReferenceFor({ cover_media_id: null, content_markdown: markdown })).toBe(
      'media://3',
    )
    expect(mapApiPostToSummary(record(null)).featuredImage).toBe('media://3')
    expect(mapApiPostToSummary(record()).featuredImage).toBe('media://3')
  })

  it('ignores a zero, negative or fractional cover id', () => {
    for (const id of [0, -4, 2.5, Number.NaN, Number.MAX_SAFE_INTEGER + 2]) {
      expect(coverReferenceFor({ cover_media_id: id, content_markdown: markdown })).toBe(
        'media://3',
      )
    }
  })
})

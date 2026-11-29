import { describe, expect, it } from 'vitest'
import type { PublicPostRecord, PublicPostSummaryRecord } from '../types/blog.types'
import { mapApiPostSummaryToBlogSummary, mapApiPostToSummary } from './blog-mapping.utils'

const summaryRecord = (extra: Record<string, unknown> = {}): PublicPostSummaryRecord =>
  ({
    id: 7,
    user_id: 1,
    title: 'Post',
    excerpt: 'Excerpt',
    reading_time: 3,
    status: 'published',
    owner: { id: 1, name: 'Ada' },
    tags: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...extra,
  }) as unknown as PublicPostSummaryRecord

const fullRecord = (extra: Record<string, unknown> = {}): PublicPostRecord =>
  ({
    id: 7,
    title: 'Post',
    content_markdown: 'Body',
    content_json: '{}',
    status: 'published',
    user_id: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...extra,
  }) as unknown as PublicPostRecord

const topic = { id: 3, slug: 'engineering', name: 'Engineering' }

describe('topic and language on posts', () => {
  it('maps a topic and a language from a summary', () => {
    const mapped = mapApiPostSummaryToBlogSummary(summaryRecord({ topic, language: 'vi' }))
    expect(mapped.topic).toEqual(topic)
    expect(mapped.language).toBe('vi')
  })

  it('maps them from a full record', () => {
    const mapped = mapApiPostToSummary(fullRecord({ topic, language: 'en' }))
    expect(mapped.topic).toEqual(topic)
    expect(mapped.language).toBe('en')
  })

  it('maps null, a missing key and malformed values to null', () => {
    const missing = mapApiPostSummaryToBlogSummary(summaryRecord())
    expect(missing.topic).toBeNull()
    expect(missing.language).toBeNull()

    const nulls = mapApiPostToSummary(fullRecord({ topic: null, language: null }))
    expect(nulls.topic).toBeNull()
    expect(nulls.language).toBeNull()

    const bad = [
      { id: 0, slug: 'engineering', name: 'Engineering' },
      { id: 1.5, slug: 'engineering', name: 'Engineering' },
      { id: 3, slug: 'Engineering', name: 'Engineering' },
      { id: 3, slug: '//evil.com', name: 'Engineering' },
      { id: 3, slug: 'engineering', name: '   ' },
      { id: 3, slug: 'engineering' },
      'engineering',
      42,
    ]
    for (const value of bad) {
      const mapped = mapApiPostSummaryToBlogSummary(summaryRecord({ topic: value, language: 'fr' }))
      expect(mapped.topic, JSON.stringify(value)).toBeNull()
      expect(mapped.language).toBeNull()
    }
  })
})

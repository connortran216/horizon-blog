import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiService } from '../services/api.service'
import { ApiProfileRepository } from './profile.repository'

afterEach(() => {
  vi.restoreAllMocks()
})

const base = { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' }

const read = async (data: Record<string, unknown>) => {
  vi.spyOn(apiService, 'get').mockResolvedValue({ data: { ...base, ...data }, message: 'ok' })
  const result = await new ApiProfileRepository().getCurrentProfile()
  if (!result.success || !result.data) throw new Error('expected a profile')
  return result.data
}

describe('ApiProfileRepository preferences mapping', () => {
  it('maps the four new profile fields', async () => {
    const profile = await read({
      preferred_language: 'vi',
      theme: 'dark',
      onboarded_at: '2026-11-30T10:00:00Z',
      topics_of_interest: [
        { slug: 'ai', name: 'AI' },
        { slug: 'Not A Slug', name: 'Bad' },
      ],
    })

    expect(profile).toMatchObject({
      preferredLanguage: 'vi',
      theme: 'dark',
      onboardedAt: '2026-11-30T10:00:00Z',
      topicsOfInterest: [{ slug: 'ai', name: 'AI' }],
    })
  })

  it('treats an unknown language as both and an unknown theme as null', async () => {
    const profile = await read({ preferred_language: 'fr', theme: 'system', onboarded_at: null })

    expect(profile.preferredLanguage).toBe('both')
    expect(profile.theme).toBeNull()
    expect(profile.onboardedAt).toBeNull()
    expect(profile.topicsOfInterest).toEqual([])
  })

  it('keeps onboarded_at undefined when the key is absent', async () => {
    const profile = await read({})

    expect(profile.onboardedAt).toBeUndefined()
  })
})

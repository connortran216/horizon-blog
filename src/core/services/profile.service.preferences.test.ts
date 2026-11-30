import { describe, expect, it, vi } from 'vitest'

import type { IProfileRepository } from '../types/profile-repository.types'
import type { UserProfile } from '../types/profile.types'
import { ApiError } from './api.service'
import { ProfileService } from './profile.service'

const profile: UserProfile = {
  id: 1,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  preferredLanguage: 'vi',
  theme: 'dark',
  onboardedAt: '2026-11-30T10:00:00Z',
  topicsOfInterest: [{ slug: 'ai', name: 'AI' }],
}

const setup = (
  result: Awaited<ReturnType<IProfileRepository['updateCurrentProfile']>> = {
    success: true,
    data: profile,
  },
) => {
  const updateCurrentProfile = vi.fn().mockResolvedValue(result)
  const service = new ProfileService({ updateCurrentProfile } as unknown as IProfileRepository)
  return { service, updateCurrentProfile }
}

describe('ProfileService.updatePreferences', () => {
  it('sends only the fields given', async () => {
    const { service, updateCurrentProfile } = setup()

    await service.updatePreferences({ theme: 'dark' })
    await service.updatePreferences({ preferredLanguage: 'en', topicSlugs: ['ai'] })

    expect(updateCurrentProfile).toHaveBeenNthCalledWith(1, { theme: 'dark' })
    expect(updateCurrentProfile).toHaveBeenNthCalledWith(2, {
      preferred_language: 'en',
      topic_slugs: ['ai'],
    })
  })

  it('never sends an empty theme or language', async () => {
    const { service, updateCurrentProfile } = setup()

    await expect(service.updatePreferences({ theme: '' as never })).rejects.toThrow(RangeError)
    await expect(service.updatePreferences({ preferredLanguage: '' as never })).rejects.toThrow(
      RangeError,
    )
    await expect(service.updatePreferences({ theme: null as never })).rejects.toThrow(RangeError)
    expect(updateCurrentProfile).not.toHaveBeenCalled()
  })

  it('refuses more than 10 topic slugs and non-slug values', async () => {
    const { service, updateCurrentProfile } = setup()
    const eleven = Array.from({ length: 11 }, (_, index) => `topic-${index}`)

    await expect(service.updatePreferences({ topicSlugs: eleven })).rejects.toThrow(RangeError)
    await expect(service.updatePreferences({ topicSlugs: ['Not A Slug'] })).rejects.toThrow(
      RangeError,
    )
    expect(updateCurrentProfile).not.toHaveBeenCalled()
  })

  it('sends complete_onboarding only as true', async () => {
    const { service, updateCurrentProfile } = setup()

    await service.updatePreferences({ completeOnboarding: true })
    await service.updatePreferences({ completeOnboarding: false, theme: 'light' })

    expect(updateCurrentProfile).toHaveBeenNthCalledWith(1, { complete_onboarding: true })
    expect(updateCurrentProfile).toHaveBeenNthCalledWith(2, { theme: 'light' })
  })

  it('refuses an empty payload instead of sending PATCH {}', async () => {
    const { service, updateCurrentProfile } = setup()

    await expect(service.updatePreferences({})).rejects.toThrow(RangeError)
    await expect(service.updatePreferences({ completeOnboarding: false })).rejects.toThrow(
      RangeError,
    )
    expect(updateCurrentProfile).not.toHaveBeenCalled()
  })

  it('keeps the status code of a failed save', async () => {
    const { service } = setup({ success: false, error: 'bad', statusCode: 400 })

    await expect(service.updatePreferences({ theme: 'dark' })).rejects.toMatchObject({
      status: 400,
    })
    await expect(service.updatePreferences({ theme: 'dark' })).rejects.toBeInstanceOf(ApiError)
  })

  it('toAuthUser carries the preferences', () => {
    const { service } = setup()

    expect(service.toAuthUser(profile)).toMatchObject({
      preferredLanguage: 'vi',
      theme: 'dark',
      onboardedAt: '2026-11-30T10:00:00Z',
      topicsOfInterest: [{ slug: 'ai', name: 'AI' }],
    })
  })
})

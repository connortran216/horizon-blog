// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import { LanguagePriorityProvider } from '../../context/LanguagePriorityContext'
import { createProfileServiceInstance } from '../../core/services/profile.service'
import type { User } from '../../core/types/common.types'
import type { UserProfile } from '../../core/types/profile.types'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../core/utils/language-priority'
import { useOnboardingFlow, type OnboardingFlow } from './useOnboardingFlow'

const updateCurrentProfile = vi.fn()
const uploadAvatar = vi.fn()
const getPublicTopics = vi.fn()
const refreshUserProfile = vi.fn()
const onDone = vi.fn()
const authUser: User = {
  id: 1,
  username: 'Ada Lovelace',
  bio: '',
  preferredLanguage: 'both',
  theme: null,
  onboardedAt: null,
  topicsOfInterest: [],
}

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: authUser, refreshUserProfile }),
}))
vi.mock('../../core/di/container', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core/di/container')>()
  return {
    ...actual,
    getProfileService: () =>
      createProfileServiceInstance({ updateCurrentProfile, uploadAvatar } as never),
    getBlogService: () => ({ getPublicTopics }),
  }
})

const profile: UserProfile = {
  id: 1,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  preferredLanguage: 'both',
  theme: null,
  onboardedAt: null,
  topicsOfInterest: [],
}
const ok = { success: true, data: profile }
const topic = (slug: string) => ({
  id: 1,
  slug,
  name: slug.toUpperCase(),
  description: '',
  postCount: 0,
})

let flow: OnboardingFlow
const Probe = () => {
  flow = useOnboardingFlow({ onDone })
  return null
}

let root: Root
let container: HTMLDivElement

const mount = async () => {
  await act(async () =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <Probe />
        </LanguagePriorityProvider>
      </ChakraProvider>,
    ),
  )
}
const run = (fn: () => void) => act(async () => fn())

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  updateCurrentProfile.mockReset().mockResolvedValue(ok)
  getPublicTopics.mockReset().mockResolvedValue([topic('ai'), topic('web')])
  refreshUserProfile.mockReset().mockResolvedValue(null)
  onDone.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useOnboardingFlow', () => {
  it('Continue on step 1 sends only changed fields', async () => {
    await mount()
    await run(() => flow.setName('Ada L'))
    await run(() => flow.next())

    expect(updateCurrentProfile).toHaveBeenCalledTimes(1)
    expect(updateCurrentProfile).toHaveBeenCalledWith({ name: 'Ada L' })
    expect(flow.step).toBe(1)
  })

  it('sends nothing on step 1 when nothing changed and still advances', async () => {
    await mount()
    await run(() => flow.next())

    expect(updateCurrentProfile).not.toHaveBeenCalled()
    expect(flow.step).toBe(1)
  })

  it('refuses a short name without a request', async () => {
    await mount()
    await run(() => flow.setName('Al'))
    await run(() => flow.next())

    expect(updateCurrentProfile).not.toHaveBeenCalled()
    expect(flow.step).toBe(0)
    expect(flow.fieldErrors.name).toBe('Your name needs at least 3 characters.')
  })

  it('Skip this step sends nothing', async () => {
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.skipStep())

    expect(updateCurrentProfile).not.toHaveBeenCalled()
    expect(flow.step).toBe(2)
  })

  it('lets the language be saved while topics are still loading', async () => {
    getPublicTopics.mockReturnValue(new Promise(() => undefined))
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.setLanguage('en'))
    await run(() => flow.next())

    expect(updateCurrentProfile).toHaveBeenCalledWith({ preferred_language: 'en' })
    expect(flow.step).toBe(2)
  })

  it('Continue on step 2 sends the language and topics and updates the browser', async () => {
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.toggleTopic('ai'))
    await run(() => flow.setLanguage('vi'))
    await run(() => flow.next())

    expect(updateCurrentProfile).toHaveBeenCalledWith({
      preferred_language: 'vi',
      topic_slugs: ['ai'],
    })
    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('vi')
    expect(flow.step).toBe(2)
  })

  it('caps the topics at 10', async () => {
    await mount()
    for (let index = 0; index < 12; index += 1) {
      await run(() => flow.toggleTopic(`topic-${index}`))
    }

    expect(flow.selectedSlugs).toHaveLength(10)
  })

  it('Finish sends theme and complete_onboarding', async () => {
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.skipStep())
    await run(() => flow.setTheme('dark'))
    await run(() => flow.finish())

    expect(updateCurrentProfile).toHaveBeenCalledWith({ theme: 'dark', complete_onboarding: true })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('Finish adds the browser language when step 2 was skipped', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.skipStep())
    await run(() => flow.finish())

    expect(updateCurrentProfile).toHaveBeenCalledWith({
      preferred_language: 'vi',
      theme: 'light',
      complete_onboarding: true,
    })
  })

  it('closing sends complete_onboarding with the browser language when not both', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'en')
    await mount()
    await run(() => flow.skipAll())

    expect(updateCurrentProfile).toHaveBeenCalledWith({
      preferred_language: 'en',
      complete_onboarding: true,
    })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('closing sends only the flag when the browser language is both', async () => {
    await mount()
    await run(() => flow.skipAll())

    expect(updateCurrentProfile).toHaveBeenCalledWith({ complete_onboarding: true })
  })

  it('stays on the step with the error on a 400', async () => {
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'bad', statusCode: 400 })
    await mount()
    await run(() => flow.setName('Ada L'))
    await run(() => flow.next())

    expect(flow.step).toBe(0)
    expect(flow.fieldErrors.name).toBe('Your name needs at least 3 characters.')
  })

  it('shows the save error and stays on the step when the network fails', async () => {
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'offline', statusCode: 0 })
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.setLanguage('en'))
    await run(() => flow.next())

    expect(flow.step).toBe(1)
    expect(flow.error).toBe("We couldn't save this step. Check your connection and try again.")
    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBeNull()
  })

  it('explains a 429', async () => {
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'slow', statusCode: 429 })
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.setLanguage('en'))
    await run(() => flow.next())

    expect(flow.error).toBe('Too many changes at once. Try again in a moment.')
  })

  it('refetches topics and unchecks a hidden one on the hidden-topic 400', async () => {
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.toggleTopic('ai'))
    await run(() => flow.toggleTopic('web'))
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'hidden', statusCode: 400 })
    getPublicTopics.mockResolvedValue([topic('ai')])
    await run(() => flow.next())

    expect(getPublicTopics).toHaveBeenLastCalledWith({ fresh: true })
    expect(flow.error).toBe('One of these topics is no longer available. We refreshed the list.')
    expect(flow.topics.topics.map((item) => item.slug)).toEqual(['ai'])
    expect(flow.selectedSlugs).toEqual(['ai'])
    expect(flow.step).toBe(1)
  })

  it('closes without reopening when the skip request fails', async () => {
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'down', statusCode: 503 })
    await mount()
    await run(() => flow.skipAll())

    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('closes on a 401 so the session flow can sign the reader out', async () => {
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'expired', statusCode: 401 })
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.skipStep())
    await run(() => flow.finish())

    expect(onDone).toHaveBeenCalledTimes(1)
    expect(refreshUserProfile).not.toHaveBeenCalled()
  })

  it('closes once and skips the refresh on a 401 while skipping', async () => {
    updateCurrentProfile.mockResolvedValue({ success: false, error: 'expired', statusCode: 401 })
    await mount()
    await run(() => flow.skipAll())

    expect(onDone).toHaveBeenCalledTimes(1)
    expect(refreshUserProfile).not.toHaveBeenCalled()
  })

  it('ignores skipAll while finish is pending: one PATCH, one onDone', async () => {
    let release: (value: unknown) => void = () => undefined
    updateCurrentProfile.mockReturnValue(new Promise((resolve) => (release = resolve)))
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.skipStep())
    await run(() => flow.finish())
    await run(() => flow.skipAll())
    await run(() => flow.finish())
    expect(updateCurrentProfile).toHaveBeenCalledTimes(1)

    await act(async () => release(ok))
    expect(updateCurrentProfile).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('restores the opening colour mode when a previewed theme is skipped', async () => {
    await mount()
    await run(() => flow.skipStep())
    await run(() => flow.skipStep())
    await run(() => flow.setTheme('dark'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await run(() => flow.skipAll())

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(updateCurrentProfile).toHaveBeenCalledWith({ complete_onboarding: true })
  })

  it('maps a 400 that names the bio to the bio field', async () => {
    updateCurrentProfile.mockResolvedValue({
      success: false,
      error: 'bio must be at most 500 characters',
      statusCode: 400,
    })
    await mount()
    await run(() => flow.setBio('A short bio'))
    await run(() => flow.next())

    expect(flow.fieldErrors.bio).toBe('Your bio can be up to 500 characters.')
    expect(flow.fieldErrors.name).toBeUndefined()
  })

  it('loads every visible topic and offers a retry when the list fails', async () => {
    getPublicTopics.mockRejectedValueOnce(new Error('down'))
    await mount()
    expect(flow.topics.status).toBe('error')

    await run(() => flow.retryTopics())
    expect(flow.topics.status).toBe('ready')
    expect(flow.topics.topics.map((item) => item.slug)).toEqual(['ai', 'web'])
  })
})

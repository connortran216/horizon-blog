// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import { LanguagePriorityProvider } from '../../context/LanguagePriorityContext'
import { AuthStatus } from '../../core/types/auth.types'
import type { User } from '../../core/types/common.types'
import OnboardingGate from './OnboardingGate'

const updateCurrentProfile = vi.fn()
let auth: { status: AuthStatus; user: User | null }

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ ...auth, refreshUserProfile: vi.fn().mockResolvedValue(null) }),
}))
vi.mock('../../core/di/container', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core/di/container')>()
  return {
    ...actual,
    getProfileService: () => ({
      updatePreferences: (input: unknown) => updateCurrentProfile(input),
    }),
    getBlogService: () => ({ getPublicTopics: vi.fn().mockResolvedValue([]) }),
  }
})

const reader = (overrides: Partial<User> = {}): User => ({
  id: 1,
  username: 'Ada Lovelace',
  preferredLanguage: 'both',
  theme: null,
  onboardedAt: null,
  topicsOfInterest: [],
  ...overrides,
})

let root: Root
let container: HTMLDivElement

const render = async (path: string) => {
  await act(async () =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <MemoryRouter initialEntries={[path]}>
            <OnboardingGate />
          </MemoryRouter>
        </LanguagePriorityProvider>
      </ChakraProvider>,
    ),
  )
}
const dialog = () => document.body.querySelector('[role="dialog"]')

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  updateCurrentProfile.mockReset().mockResolvedValue({})
  auth = { status: AuthStatus.AUTHENTICATED, user: reader() }
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('OnboardingGate', () => {
  it('opens on an allowed page for a not-yet-onboarded user', async () => {
    await render('/blog')

    expect(dialog()?.textContent).toContain('Welcome to Horizon')
  })

  it('waits on /login and the editor', async () => {
    await render('/login')
    expect(dialog()).toBeNull()

    await render('/blog-editor')
    expect(dialog()).toBeNull()
  })

  it('stays closed for guests, onboarded users and a profile without the key', async () => {
    auth = { status: AuthStatus.UNAUTHENTICATED, user: null }
    await render('/blog')
    expect(dialog()).toBeNull()

    auth = {
      status: AuthStatus.AUTHENTICATED,
      user: reader({ onboardedAt: '2026-11-30T10:00:00Z' }),
    }
    await render('/blog')
    expect(dialog()).toBeNull()

    auth = { status: AuthStatus.AUTHENTICATED, user: reader({ onboardedAt: undefined }) }
    await render('/blog')
    expect(dialog()).toBeNull()

    auth = { status: AuthStatus.LOADING, user: reader() }
    await render('/blog')
    expect(dialog()).toBeNull()
  })

  it('closes on skip and does not reopen in the same page session', async () => {
    await render('/blog')
    const close = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Skip onboarding"]',
    )!

    await act(async () => close.click())
    expect(updateCurrentProfile).toHaveBeenCalledWith({ completeOnboarding: true })
    expect(dialog()).toBeNull()

    // The auth user still says not onboarded until the refresh lands; it stays closed.
    await render('/blog')
    expect(dialog()).toBeNull()
  })
})

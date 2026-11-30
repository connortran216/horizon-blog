// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider, useColorMode } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../theme/horizon'
import { ApiError } from '../core/services/api.service'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../core/utils/language-priority'
import type { User } from '../core/types/common.types'
import { AccountPreferencesProvider, useAccountPreferences } from './AccountPreferencesContext'
import { LanguagePriorityProvider, useLanguagePriority } from './LanguagePriorityContext'

const updatePreferences = vi.fn()
let authUser: User | null = null

vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: authUser }) }))
vi.mock('../core/di/container', () => ({ getProfileService: () => ({ updatePreferences }) }))

const ONBOARDED = '2026-11-30T10:00:00Z'
const account = (overrides: Partial<User> = {}): User => ({
  id: 1,
  username: 'ada',
  preferredLanguage: 'vi',
  theme: 'dark',
  onboardedAt: ONBOARDED,
  ...overrides,
})

const Probe = () => {
  const { priority } = useLanguagePriority()
  const { colorMode } = useColorMode()
  const { chooseLanguageOrder, chooseTheme } = useAccountPreferences()
  return (
    <div>
      <output data-testid="state">{`${priority}|${colorMode}`}</output>
      <button data-testid="en" onClick={() => chooseLanguageOrder('en')} />
      <button data-testid="dark" onClick={() => chooseTheme('dark')} />
    </div>
  )
}

let root: Root
let container: HTMLDivElement

const render = () =>
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <AccountPreferencesProvider>
            <Probe />
          </AccountPreferencesProvider>
        </LanguagePriorityProvider>
      </ChakraProvider>,
    ),
  )

const state = () => container.querySelector('[data-testid="state"]')?.textContent
const click = (id: string) =>
  act(() => container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click())
const flush = () => act(async () => undefined)

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  authUser = null
  updatePreferences.mockReset().mockResolvedValue({})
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

describe('AccountPreferencesProvider', () => {
  it('applies account values once when an onboarded user signs in', () => {
    authUser = account()
    render()

    expect(state()).toBe('vi|dark')
    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('vi')
    expect(updatePreferences).not.toHaveBeenCalled()
  })

  it('applies after a password login once the profile arrives after the auth user', () => {
    authUser = { id: 1, username: 'ada' }
    render()
    expect(state()).toBe('both|light')

    authUser = account()
    render()
    expect(state()).toBe('vi|dark')
  })

  it('does not re-apply after refreshUserProfile', async () => {
    authUser = account()
    render()
    click('en')
    await flush()
    expect(state()).toBe('en|dark')

    authUser = account()
    render()
    expect(state()).toBe('en|dark')
  })

  it('leaves the browser values for a user not yet onboarded', () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    window.localStorage.setItem('chakra-ui-color-mode', 'dark')
    authUser = account({ onboardedAt: null, preferredLanguage: 'both', theme: null })
    render()

    expect(state()).toBe('vi|dark')
  })

  it('keeps the browser colour mode when the account theme is null', () => {
    window.localStorage.setItem('chakra-ui-color-mode', 'dark')
    authUser = account({ theme: null })
    render()

    expect(state()).toBe('vi|dark')
  })

  it('sends nothing when the chosen order or mode is already the current one', async () => {
    authUser = account()
    render()
    click('dark')
    await flush()
    expect(updatePreferences).not.toHaveBeenCalled()

    click('en')
    click('en')
    await flush()
    expect(updatePreferences).toHaveBeenCalledTimes(1)
  })

  it('patches the language when a signed-in reader changes it', async () => {
    authUser = account()
    render()
    click('en')
    await flush()

    expect(state()).toBe('en|dark')
    expect(updatePreferences).toHaveBeenCalledTimes(1)
    expect(updatePreferences).toHaveBeenCalledWith({ preferredLanguage: 'en' })
  })

  it('patches the theme when a signed-in reader changes it', async () => {
    authUser = account({ theme: 'light', onboardedAt: null })
    render()
    click('dark')
    await flush()

    expect(updatePreferences).toHaveBeenCalledWith({ theme: 'dark' })
  })

  it('patches nothing for a guest', async () => {
    render()
    click('en')
    click('dark')
    await flush()

    expect(state()).toBe('en|dark')
    expect(updatePreferences).not.toHaveBeenCalled()
  })

  it('keeps the browser value and toasts when the patch fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    updatePreferences.mockRejectedValue(new ApiError('down', 503))
    authUser = account()
    render()
    click('en')
    await flush()

    expect(state()).toBe('en|dark')
    expect(document.body.textContent).toContain('Saved in this browser only')
  })

  it('does not toast a 401, which the session flow handles', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    updatePreferences.mockRejectedValue(new ApiError('expired', 401))
    authUser = account()
    render()
    click('en')
    await flush()

    expect(document.body.textContent).not.toContain('Saved in this browser only')
  })

  it('does not patch on a storage event from another tab', async () => {
    authUser = account()
    render()
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: LANGUAGE_PRIORITY_STORAGE_KEY, newValue: 'en' }),
      )
    })
    await flush()

    expect(state()).toBe('en|dark')
    expect(updatePreferences).not.toHaveBeenCalled()
  })

  it('re-applies for a different account signing in', () => {
    authUser = account()
    render()
    authUser = null
    render()
    authUser = account({ id: 2, preferredLanguage: 'en', theme: 'light' })
    render()

    expect(state()).toBe('en|light')
  })
})

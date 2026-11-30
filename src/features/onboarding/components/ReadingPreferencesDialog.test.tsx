// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { LanguagePriorityProvider } from '../../../context/LanguagePriorityContext'
import { ApiError } from '../../../core/services/api.service'
import type { User } from '../../../core/types/common.types'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../../core/utils/language-priority'
import ReadingPreferencesDialog from './ReadingPreferencesDialog'

const updatePreferences = vi.fn()
const getPublicTopics = vi.fn()
const refreshUserProfile = vi.fn()
const onClose = vi.fn()
const onSaved = vi.fn()

const authUser: User = {
  id: 1,
  username: 'Ada Lovelace',
  // Stale on purpose: the browser is the live copy of language and theme.
  preferredLanguage: 'en',
  theme: null,
  onboardedAt: '2026-11-30T10:00:00Z',
  topicsOfInterest: [{ slug: 'ai', name: 'AI' }],
}

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: authUser, refreshUserProfile }),
}))
vi.mock('../../../core/di/container', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core/di/container')>()
  return {
    ...actual,
    getProfileService: () => ({ updatePreferences }),
    getBlogService: () => ({ getPublicTopics }),
  }
})

const topic = (slug: string) => ({
  id: 1,
  slug,
  name: slug.toUpperCase(),
  description: '',
  postCount: 0,
})

let root: Root
let container: HTMLDivElement

const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement
const input = (selector: string) => dialog().querySelector<HTMLInputElement>(selector)!
const button = (label: string) =>
  Array.from(dialog().querySelectorAll('button')).find((item) => item.textContent === label)!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
  window.localStorage.setItem('chakra-ui-color-mode', 'dark')
  updatePreferences.mockReset().mockResolvedValue({})
  getPublicTopics.mockReset().mockResolvedValue([topic('ai'), topic('web')])
  refreshUserProfile.mockReset().mockResolvedValue(null)
  onClose.mockReset()
  onSaved.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  // Chakra reads the stored colour mode after the first render, so open the dialog on the next.
  const render = (isOpen: boolean) =>
    act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <LanguagePriorityProvider>
            <ReadingPreferencesDialog isOpen={isOpen} onClose={onClose} onSaved={onSaved} />
          </LanguagePriorityProvider>
        </ChakraProvider>,
      ),
    )
  await render(false)
  await render(true)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ReadingPreferencesDialog', () => {
  it("prefills the account's topics and the browser's live language and theme", () => {
    expect(dialog().textContent).toContain('Reading preferences')
    const boxes = Array.from(dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    expect(boxes.map((box) => box.checked)).toEqual([true, false])
    expect(input('input[type="radio"][value="vi"]').checked).toBe(true)
    expect(input('input[type="radio"][value="en"]').checked).toBe(false)
    expect(input('input[type="radio"][value="dark"]').checked).toBe(true)
  })

  it('sends only what changed and never the stale account language', async () => {
    const [, web] = Array.from(
      dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    )
    await act(async () => web.click())
    await act(async () => button('Save preferences').click())

    expect(updatePreferences).toHaveBeenCalledWith({ topicSlugs: ['ai', 'web'] })
  })

  it('closes without a request when nothing changed', async () => {
    await act(async () => button('Save preferences').click())

    expect(updatePreferences).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('saves topics, language and theme in one request', async () => {
    const [, web] = Array.from(
      dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    )
    await act(async () => web.click())
    await act(async () => input('input[type="radio"][value="en"]').click())
    await act(async () => input('input[type="radio"][value="light"]').click())
    await act(async () => button('Save preferences').click())

    expect(updatePreferences).toHaveBeenCalledTimes(1)
    expect(updatePreferences).toHaveBeenCalledWith({
      preferredLanguage: 'en',
      theme: 'light',
      topicSlugs: ['ai', 'web'],
    })
    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('en')
    expect(onClose).toHaveBeenCalled()
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('Preferences saved')
  })

  it('shows the error and keeps the dialog open on failure', async () => {
    updatePreferences.mockRejectedValue(new ApiError('down', 503))
    await act(async () => input('input[type="radio"][value="en"]').click())
    await act(async () => button('Save preferences').click())

    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe(
      "We couldn't save this step. Check your connection and try again.",
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('vi')
  })

  it('refreshes the list and unchecks a topic the server refuses as hidden', async () => {
    const [, web] = Array.from(
      dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    )
    await act(async () => web.click())
    updatePreferences.mockRejectedValue(new ApiError('hidden', 400))
    getPublicTopics.mockResolvedValue([topic('ai')])
    await act(async () => button('Save preferences').click())

    expect(getPublicTopics).toHaveBeenLastCalledWith({ fresh: true })
    const boxes = Array.from(dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    expect(boxes.map((box) => box.checked)).toEqual([true])
    expect(onClose).not.toHaveBeenCalled()
  })
})

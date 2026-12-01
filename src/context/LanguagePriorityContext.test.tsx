// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../core/utils/language-priority'
import { LanguagePriorityProvider, useLanguagePriority } from './LanguagePriorityContext'

let latest: ReturnType<typeof useLanguagePriority>
const Probe = () => {
  latest = useLanguagePriority()
  return <p>{latest.priority}</p>
}

describe('LanguagePriorityProvider', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  const mount = () =>
    act(async () =>
      root.render(
        <LanguagePriorityProvider>
          <Probe />
        </LanguagePriorityProvider>,
      ),
    )

  it('starts from the stored value', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    await mount()
    expect(container.textContent).toBe('vi')
  })

  it('starts from both with nothing stored', async () => {
    await mount()
    expect(container.textContent).toBe('both')
  })

  it('persists a new choice', async () => {
    await mount()
    await act(async () => latest.setPriority('en'))
    expect(container.textContent).toBe('en')
    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('en')
  })

  it('keeps the choice for the session when storage throws', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    await mount()
    await act(async () => latest.setPriority('vi'))
    expect(container.textContent).toBe('vi')
  })

  it('follows a storage event for its key', async () => {
    await mount()
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: LANGUAGE_PRIORITY_STORAGE_KEY, newValue: 'vi' }),
      )
    })
    expect(container.textContent).toBe('vi')
  })

  it('re-reads the stored value when another tab clears storage (null key)', async () => {
    window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, 'vi')
    await mount()
    expect(container.textContent).toBe('vi')
    window.localStorage.clear()
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })
    expect(container.textContent).toBe('both')
  })

  it('ignores storage events for other keys', async () => {
    await mount()
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'something_else', newValue: 'vi' }))
    })
    expect(container.textContent).toBe('both')
  })

  it('removes its storage listener on unmount', async () => {
    const remove = vi.spyOn(window, 'removeEventListener')
    await mount()
    act(() => root.unmount())
    expect(remove).toHaveBeenCalledWith('storage', expect.any(Function))
    root = createRoot(container)
  })
})

// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import { LanguagePriorityProvider } from '../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../core/utils/language-priority'
import LanguagePriorityMenu from './LanguagePriorityMenu'

let root: Root
let container: HTMLDivElement

const mount = (stored?: string) => {
  window.localStorage.clear()
  if (stored) window.localStorage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, stored)
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider key={stored ?? 'default'}>
          <LanguagePriorityMenu />
        </LanguagePriorityProvider>
      </ChakraProvider>,
    ),
  )
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('LanguagePriorityMenu', () => {
  it('names the trigger with the current option', () => {
    mount()
    expect(container.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Language order: Both languages',
    )

    mount('vi')
    expect(container.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Language order: Vietnamese first',
    )
  })

  it('marks the current option checked', () => {
    mount('en')
    const items = Array.from(container.querySelectorAll('[role="menuitemradio"]'))

    expect(items.map((item) => item.textContent)).toEqual([
      'Both languages',
      'English first',
      'Vietnamese first',
    ])
    expect(items.map((item) => item.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ])
  })

  it('stores a new choice and updates the trigger', () => {
    mount()
    const english = container.querySelectorAll<HTMLElement>('[role="menuitemradio"]')[1]

    act(() => english.click())

    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('en')
    expect(container.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Language order: English first',
    )
  })
})

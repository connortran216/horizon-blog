// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import { LanguagePriorityProvider } from '../../context/LanguagePriorityContext'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from '../../core/utils/language-priority'
import LanguagePriorityRadios from './LanguagePriorityRadios'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <LanguagePriorityRadios />
        </LanguagePriorityProvider>
      </ChakraProvider>,
    ),
  )
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('LanguagePriorityRadios', () => {
  it('groups three radios under one legend', () => {
    const group = container.querySelector('[role="group"]')!
    const labelId = group.getAttribute('aria-labelledby')!

    expect(container.querySelector(`#${CSS.escape(labelId)}`)?.textContent).toBe('Language order')
    const radios = Array.from(group.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
    expect(radios).toHaveLength(3)
    expect(radios.map((radio) => radio.value)).toEqual(['both', 'en', 'vi'])
    expect(radios.map((radio) => radio.checked)).toEqual([true, false, false])
    expect(group.textContent).toContain('Both languages')
    expect(group.textContent).toContain('English first')
    expect(group.textContent).toContain('Vietnamese first')
    expect(container.textContent).toContain('Your choice is saved in this browser.')
  })

  it('stores the chosen option', () => {
    const vietnamese = container.querySelector<HTMLInputElement>('input[value="vi"]')!

    act(() => vietnamese.click())

    expect(window.localStorage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY)).toBe('vi')
    expect(container.querySelector<HTMLInputElement>('input[value="vi"]')!.checked).toBe(true)
  })
})

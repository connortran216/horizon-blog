// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import { LanguagePriorityProvider } from '../../context/LanguagePriorityContext'
import LanguagePriorityMenu from './LanguagePriorityMenu'
import LanguagePriorityRadios from './LanguagePriorityRadios'

const chooseLanguageOrder = vi.fn()
vi.mock('../../context/AccountPreferencesContext', () => ({
  useAccountPreferences: () => ({ chooseLanguageOrder, chooseTheme: vi.fn() }),
}))

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  chooseLanguageOrder.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <LanguagePriorityProvider>
          <LanguagePriorityMenu />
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

describe('language order controls', () => {
  it('chooses through the account preference from the header menu', () => {
    const vietnamese = Array.from(
      container.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    ).find((item) => item.textContent === 'Vietnamese first')!
    act(() => vietnamese.click())

    expect(chooseLanguageOrder).toHaveBeenCalledWith('vi')
  })

  it('chooses through the account preference from the mobile radios', () => {
    act(() => container.querySelector<HTMLInputElement>('input[type="radio"][value="en"]')!.click())

    expect(chooseLanguageOrder).toHaveBeenCalledWith('en')
  })
})

// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import Navbar from './Navbar'

const chooseTheme = vi.fn()
const chooseLanguageOrder = vi.fn()

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'reader' }, logout: vi.fn() }),
}))
vi.mock('../../context/AccountPreferencesContext', () => ({
  useAccountPreferences: () => ({ chooseTheme, chooseLanguageOrder }),
}))

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  chooseTheme.mockReset()
  chooseLanguageOrder.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </ChakraProvider>,
    ),
  )
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('Navbar account preferences', () => {
  it('wires the header theme toggle to the account preference', () => {
    const dark = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => /dark/i.test(button.getAttribute('aria-label') ?? ''),
    )!

    act(() => dark.click())

    expect(chooseTheme).toHaveBeenCalledWith('dark')
  })

  it('chooses the language order through the account preference from the account menu', () => {
    const english = Array.from(
      container.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    ).find((item) => item.textContent === 'English first')!

    act(() => english.click())

    expect(chooseLanguageOrder).toHaveBeenCalledWith('en')
  })
})

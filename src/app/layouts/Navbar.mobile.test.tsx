// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import Navbar from './Navbar'

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
}))

let root: Root
let container: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <Navbar />
          <main>
            <button>Page content</button>
          </main>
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
const trigger = () =>
  container.querySelector<HTMLButtonElement>('[aria-controls="site-navigation-mobile"]')!
const panel = () => container.querySelector<HTMLElement>('#site-navigation-mobile')

it('opens outside document flow and closes with Escape, returning focus', () => {
  act(() => trigger().click())
  expect(getComputedStyle(panel()!).position).toBe('absolute')
  expect(getComputedStyle(panel()!).top).toBe('100%')
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
  expect(panel()).toBeNull()
  expect(document.activeElement).toBe(trigger())
})

it('dismisses on an outside pointer click and on navigation', () => {
  act(() => trigger().click())
  const outside = container.querySelector('main button')!
  act(() => {
    outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    outside.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  expect(panel()).toBeNull()
  act(() => trigger().click())
  act(() => panel()!.querySelector<HTMLAnchorElement>('a[href="/contact"]')!.click())
  expect(panel()).toBeNull()
})

it('lists Write in the mobile menu, leading to /write', () => {
  act(() => trigger().click())
  expect(panel()!.querySelector('a[href="/write"]')?.textContent).toBe('Write')
})

it('offers the language order in the mobile menu', () => {
  act(() => trigger().click())
  const group = panel()!.querySelector('[role="group"]')!

  const legend = panel()!.querySelector(`#${CSS.escape(group.getAttribute('aria-labelledby')!)}`)

  expect(legend?.textContent).toBe('Language order')
  expect(panel()!.textContent).toContain('Your choice is saved in this browser.')
  expect(group.querySelectorAll('input[type="radio"]')).toHaveLength(3)
})

it('puts the search field at the top of the mobile menu', () => {
  act(() => trigger().click())
  const field = panel()!.querySelector<HTMLInputElement>('input[type="search"]')!

  expect(field).not.toBeNull()
  expect(panel()!.querySelector(`label[for="${field.id}"]`)?.textContent).toContain(
    'Search Horizon',
  )
  // Before the site links and the language order.
  const first = panel()!.querySelector('input, a')
  expect(first).toBe(field)
})

it('closes the mobile menu when a search is submitted with Enter', () => {
  act(() => trigger().click())
  const field = panel()!.querySelector<HTMLInputElement>('input[type="search"]')!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    setter.call(field, 'go')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  act(() => {
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
  })

  expect(panel()).toBeNull()
})

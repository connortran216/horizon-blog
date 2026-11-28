// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import Navbar from './Navbar'

const authState: { user: unknown } = { user: null }

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: authState.user, logout: vi.fn() }),
}))

let root: Root
let container: HTMLDivElement

const render = (user: unknown) => {
  authState.user = user
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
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
}

beforeEach(() => {
  authState.user = null
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const writeLink = () =>
  Array.from(container.querySelectorAll<HTMLAnchorElement>('header a[href]')).find(
    (a) => a.textContent === 'Write' && !a.closest('#site-navigation-mobile'),
  )!

it('keeps the Write link inline-flex for a writer at every width', () => {
  render({
    id: 1,
    username: 'writer',
    authorization: { role: 'author', permissions: ['content:manage:own'] },
  })
  expect(getComputedStyle(writeLink()).display).toBe('inline-flex')
})

it('hides the Write link below sm for a non-writer', () => {
  render(null)
  expect(getComputedStyle(writeLink()).display).toBe('none')
})

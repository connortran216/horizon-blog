// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../theme/horizon'
import Navbar from './Navbar'

const auth: { user: { id: number; username: string } | null } = {
  user: { id: 1, username: 'reader' },
}
const notifications = vi.hoisted(() => ({ count: 0 }))

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, logout: vi.fn() }),
}))
vi.mock('../../features/notifications/NotificationCountContext', () => ({
  useNotificationCount: () => ({
    count: notifications.count,
    announcement: '',
    markedOne: () => undefined,
    markedAll: () => undefined,
  }),
}))

let root: Root
let container: HTMLDivElement

const mount = () => {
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
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  auth.user = { id: 1, username: 'reader' }
  notifications.count = 0
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const trigger = () =>
  container.querySelector<HTMLButtonElement>('[aria-controls="site-navigation-mobile"]')!
const panel = () => container.querySelector<HTMLElement>('#site-navigation-mobile')

describe('Navbar notifications below sm', () => {
  it('lists Notifications with the count first in the mobile menu for a signed-in reader', () => {
    notifications.count = 3
    mount()
    act(() => trigger().click())
    const links = Array.from(panel()!.querySelectorAll<HTMLAnchorElement>('nav a'))

    expect(links[0].getAttribute('href')).toBe('/notifications')
    expect(links[0].textContent).toBe('Notifications (3)')
  })

  it('shows 99+ for 100 and no count for 0 in the mobile menu link', () => {
    notifications.count = 100
    mount()
    act(() => trigger().click())
    expect(panel()!.querySelector('a[href="/notifications"]')?.textContent).toBe(
      'Notifications (99+)',
    )
    act(() => root.unmount())
    container.remove()

    notifications.count = 0
    mount()
    act(() => trigger().click())
    expect(panel()!.querySelector('a[href="/notifications"]')?.textContent).toBe('Notifications')
  })

  it('names the menu button with the unread count and draws an unread dot', () => {
    notifications.count = 3
    mount()

    expect(trigger().getAttribute('aria-label')).toBe('Open menu, 3 unread notifications')
    expect(trigger().querySelector('[data-unread-dot]')).not.toBeNull()
  })

  it('leaves the menu button plain when nothing is unread', () => {
    mount()

    expect(trigger().getAttribute('aria-label')).toBe('Open menu')
    expect(trigger().querySelector('[data-unread-dot]')).toBeNull()
  })

  it('shows a guest nothing new: no link, no dot, no count in the name', () => {
    auth.user = null
    notifications.count = 5
    mount()
    act(() => trigger().click())

    expect(trigger().getAttribute('aria-label')).toBe('Close menu')
    expect(panel()!.querySelector('a[href="/notifications"]')).toBeNull()
    expect(container.querySelector('[data-unread-dot]')).toBeNull()
  })
})

// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'

import { AuthProvider, useAuth } from './AuthContext'

const clearReturnDestination = vi.fn()
const logoutService = vi.fn()

vi.mock('../features/auth/utils/returnDestination', () => ({
  clearReturnDestination: () => clearReturnDestination(),
}))
vi.mock('../core/services/auth.service', () => ({
  authService: {
    restoreSession: vi.fn().mockResolvedValue(false),
    logout: () => logoutService(),
  },
}))
vi.mock('../core/services/auth-session.service', () => ({
  authSessionService: { subscribe: () => () => undefined },
}))
vi.mock('../core/di/container', () => ({ getProfileService: vi.fn() }))

beforeEach(() => {
  clearReturnDestination.mockClear()
  logoutService.mockReset()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

const mountLogout = async () => {
  let logout!: () => Promise<unknown>
  const Probe = () => {
    logout = useAuth().logout
    return null
  }
  const container = document.createElement('div')
  const root = createRoot(container)
  await act(async () =>
    root.render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    ),
  )
  return { logout: () => logout(), unmount: () => act(() => root.unmount()) }
}

it('forgets the remembered return destination on sign-out', async () => {
  logoutService.mockResolvedValue({ revoked: true })
  const view = await mountLogout()
  await act(async () => {
    await view.logout()
  })
  expect(clearReturnDestination).toHaveBeenCalledTimes(1)
  view.unmount()
})

it('forgets it even when server revocation fails', async () => {
  logoutService.mockRejectedValue(new Error('network'))
  const view = await mountLogout()
  await act(async () => {
    await view.logout().catch(() => undefined)
  })
  expect(clearReturnDestination).toHaveBeenCalledTimes(1)
  view.unmount()
})

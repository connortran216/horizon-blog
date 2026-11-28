// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'

import { AuthStatus } from '../../../core/types/auth.types'
import LoginCallbackPage from './LoginCallbackPage'

const clearReturnDestination = vi.fn()
const navigate = vi.fn()
const authState = { status: AuthStatus.AUTHENTICATED, user: { id: 1 } as unknown }

vi.mock('../utils/returnDestination', () => ({
  clearReturnDestination: () => clearReturnDestination(),
}))
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => authState }))
vi.mock('../../../design-system', () => ({
  AuthCallbackFeedback: () => null,
  AuthPanel: ({ children }: { children: unknown }) => children,
}))

beforeEach(() => {
  clearReturnDestination.mockClear()
  navigate.mockClear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

const mount = (hash: string) => {
  window.location.hash = hash
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<LoginCallbackPage />))
  act(() => root.unmount())
}

it('clears the remembered destination once the Google sign-in succeeds', () => {
  authState.status = AuthStatus.AUTHENTICATED
  authState.user = { id: 1 }
  mount('#redirect_to=%2Fblog-editor')
  expect(navigate).toHaveBeenCalledWith('/blog-editor', { replace: true })
  expect(clearReturnDestination).toHaveBeenCalledTimes(1)
})

it('keeps it when the Google sign-in fails', () => {
  authState.status = AuthStatus.UNAUTHENTICATED
  authState.user = null
  mount('#error=oauth_cancelled')
  expect(clearReturnDestination).not.toHaveBeenCalled()
})

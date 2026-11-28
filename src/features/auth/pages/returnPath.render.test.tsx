// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'

import horizonTheme from '../../../theme/horizon'
import LoginPage from './LoginPage'
import RegisterPage from './RegisterPage'

const navigate = vi.fn()
const login = vi.fn()
const register = vi.fn()
const rememberReturnDestination = vi.fn()
const clearReturnDestination = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}))
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ login, register, isLoading: false }),
}))
vi.mock('../successBurst', () => ({ playSuccessBurst: vi.fn().mockResolvedValue(undefined) }))
vi.mock('../utils/returnDestination', () => ({
  rememberReturnDestination: (value?: string) => rememberReturnDestination(value),
  clearReturnDestination: () => clearReturnDestination(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

const type = (container: HTMLElement, selector: string, value: string) => {
  const input = container.querySelector<HTMLInputElement>(selector)!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

const mount = (element: React.ReactElement) => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() =>
    root.render(
      <ChakraProvider theme={horizonTheme}>
        <MemoryRouter initialEntries={[{ pathname: '/x', state: { from: '/blog-editor' } }]}>
          {element}
        </MemoryRouter>
      </ChakraProvider>,
    ),
  )
  return container
}

const submit = async (container: HTMLElement) => {
  await act(async () => {
    container.querySelector('form')!.requestSubmit()
  })
}

it('RegisterPage remembers the editor destination on the verify-email branch', async () => {
  register.mockResolvedValue({ pending: true })
  const container = mount(<RegisterPage />)
  type(container, 'input[name="name"]', 'Reader')
  type(container, 'input[name="email"]', 'reader@example.com')
  type(container, 'input[name="password"]', 'Str0ng!Passw0rd#1')
  type(container, 'input[name="confirmPassword"]', 'Str0ng!Passw0rd#1')
  await submit(container)

  expect(register).toHaveBeenCalled()
  expect(rememberReturnDestination).toHaveBeenCalledWith('/blog-editor')
  expect(navigate).toHaveBeenCalledWith('/verify-email', {
    replace: true,
    state: { email: 'reader@example.com', from: '/blog-editor' },
  })
})

it('LoginPage clears the remembered destination on success and goes to the editor', async () => {
  login.mockResolvedValue(undefined)
  const container = mount(<LoginPage />)
  type(container, 'input[type="email"]', 'reader@example.com')
  type(container, 'input[type="password"]', 'Str0ng!Passw0rd#1')
  await submit(container)

  expect(clearReturnDestination).toHaveBeenCalledTimes(1)
  expect(navigate).toHaveBeenCalledWith('/blog-editor', { replace: true })
})

it('LoginPage keeps the remembered destination when sign-in fails', async () => {
  login.mockRejectedValue(new Error('bad'))
  const container = mount(<LoginPage />)
  type(container, 'input[type="email"]', 'reader@example.com')
  type(container, 'input[type="password"]', 'wrong')
  await submit(container)

  expect(clearReturnDestination).not.toHaveBeenCalled()
})

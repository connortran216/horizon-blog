// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import theme from './theme/horizon'
import { apiService } from './core/services/api.service'
import Routes from './Routes'

const auth = vi.hoisted(() => ({ status: 'authenticated', user: null as unknown }))

vi.mock('./context/AuthContext', () => ({ useAuth: () => auth }))

describe('/admin/topics guard', () => {
  it('shows the not-available panel and requests nothing without taxonomy:manage', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    auth.user = {
      id: 3,
      username: 'author',
      authorization: { role: 'author', permissions: ['content:manage:own', 'roles:assign'] },
    }
    const get = vi.spyOn(apiService, 'get').mockResolvedValue({ data: [] })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/admin/topics']}>
          <ChakraProvider theme={theme}>
            <Routes />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))

    expect(container.textContent).toContain('This workspace is not available to your account')
    expect(get).not.toHaveBeenCalled()

    act(() => root.unmount())
    container.remove()
  })
})

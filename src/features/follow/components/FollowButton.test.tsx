// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import { AuthStatus } from '../../../core/types/auth.types'
import theme from '../../../theme/horizon'
import { followStore } from '../followStore'
import { FollowButton } from './FollowButton'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 1 },
  status: AuthStatus.AUTHENTICATED,
}

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => auth,
}))

const api = vi.hoisted(() => ({
  followApi: {
    getFollowState: vi.fn(),
    follow: vi.fn(),
    unfollow: vi.fn(),
  },
}))

vi.mock('../follow.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../follow.api')>()),
  followApi: api.followApi,
}))

vi.mock('../../../core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../core')>()),
  getBlogService: () => ({ invalidatePublicAuthorProfile: vi.fn() }),
}))

const state = (following: boolean, count = 5) => ({
  user_id: 9,
  following,
  follower_count: count,
})

const tree = (props: Partial<React.ComponentProps<typeof FollowButton>> = {}) => (
  <ChakraProvider theme={theme}>
    <MemoryRouter initialEntries={['/blog/post?x=1#comments']}>
      <Routes>
        <Route path="*" element={<FollowButton authorId={9} authorName="Ada" {...props} />} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>
  </ChakraProvider>
)

function LoginProbe() {
  const location = useLocation()
  return <p data-testid="login">{(location.state as { from: string }).from}</p>
}

let container: HTMLDivElement
let root: Root

const mount = async (props: Partial<React.ComponentProps<typeof FollowButton>> = {}) =>
  act(async () => root.render(tree(props)))
const button = () => container.querySelector('button')

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  auth.user = { id: 1 }
  auth.status = AuthStatus.AUTHENTICATED
  api.followApi.getFollowState.mockReset().mockResolvedValue(state(false))
  api.followApi.follow.mockReset().mockResolvedValue(state(true, 6))
  api.followApi.unfollow.mockReset().mockResolvedValue(state(false, 5))
  followStore.reset()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  followStore.bindViewer(null)
  vi.useRealTimers()
})

describe('FollowButton', () => {
  it('renders Follow with aria-pressed false', () => {
    const html = renderToStaticMarkup(tree())

    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain('aria-label="Follow Ada"')
    expect(html).toContain('>Follow<')
  })

  it('keeps the name Follow {name} and sets aria-pressed when following', async () => {
    api.followApi.getFollowState.mockResolvedValue(state(true))
    await mount()

    expect(button()?.getAttribute('aria-label')).toBe('Follow Ada')
    expect(button()?.getAttribute('aria-pressed')).toBe('true')
    expect(button()?.textContent).toBe('Following')
  })

  it('renders a sign-in link for a guest with the full return path', async () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await mount()

    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('/login')
    expect(link?.getAttribute('aria-label')).toBe('Sign in to follow Ada')
    expect(container.querySelector('button')).toBeNull()

    await act(async () =>
      link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })),
    )

    expect(container.querySelector('[data-testid="login"]')?.textContent).toBe(
      '/blog/post?x=1#comments',
    )
  })

  it('renders nothing for your own id or an unknown author', async () => {
    await mount({ authorId: 1 })
    expect(container.querySelector('button, a, [role="status"]')).toBeNull()

    await mount({ authorId: undefined })
    expect(container.querySelector('button, a, [role="status"]')).toBeNull()
  })

  it('renders nothing while the session is still being restored', async () => {
    auth.user = null
    auth.status = AuthStatus.LOADING
    await mount()

    expect(container.querySelector('button, a, [role="status"]')).toBeNull()
  })

  it('sends no follow request on mount after a guest returns', async () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await mount()
    expect(container.querySelector('a[href="/login"]')).not.toBeNull()

    // The guest signs in and comes back to the same page.
    auth.user = { id: 1 }
    auth.status = AuthStatus.AUTHENTICATED
    await mount()

    expect(api.followApi.follow).not.toHaveBeenCalled()
    expect(api.followApi.unfollow).not.toHaveBeenCalled()
    expect(button()?.getAttribute('aria-pressed')).toBe('false')
  })

  it('mounts the status region before any message', async () => {
    await mount()

    const region = container.querySelector('[role="status"]')
    expect(region).not.toBeNull()
    expect(region?.textContent).toBe('')

    await act(async () => button()?.click())

    expect(container.querySelector('[role="status"]')?.textContent).toBe('You follow Ada.')
    expect(button()?.getAttribute('aria-pressed')).toBe('true')
    expect(button()?.textContent).toBe('Following')
  })

  it('keeps focus on the button after a 429', async () => {
    api.followApi.follow.mockRejectedValue(new ApiError('slow', 429, 5000))
    await mount()
    button()?.focus()

    await act(async () => button()?.click())

    expect(document.activeElement).toBe(button())
  })

  it('shows the rate-limit message and disables for the wait', async () => {
    vi.useFakeTimers()
    api.followApi.follow.mockRejectedValue(new ApiError('slow', 429, 5000))
    await mount()
    await act(async () => vi.advanceTimersByTimeAsync(0))

    await act(async () => button()?.click())

    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Too many follow changes. Try again in 5 seconds.',
    )
    expect(button()?.getAttribute('aria-disabled')).toBe('true')
    expect(button()?.getAttribute('aria-pressed')).toBe('false')

    await act(async () => button()?.click())
    expect(api.followApi.follow).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTimeAsync(5000))
    expect(button()?.getAttribute('aria-disabled')).toBeNull()
    expect(container.querySelector('[role="status"]')?.textContent).toBe('')
  })
})

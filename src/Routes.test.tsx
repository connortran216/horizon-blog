// @vitest-environment jsdom

/**
 * The route permission matrix, as markup.
 *
 * `ProtectedRoute` has its own tests for how one gate behaves. What those
 * cannot catch is a gate attached to the wrong address, which is exactly what
 * happened here: `analytics:read:own` was declared on the two `/profile`
 * routes while `/analytics` carried no permission at all, so a member who
 * typed `/analytics` walked straight in and a member who opened their own
 * profile was refused. FR-004 names the three permissions and the routes they
 * belong to, and this file pins each pairing to an address.
 *
 * Only the denial surface is asserted, in both directions. A permitted route
 * renders a `lazy` page that suspends under `renderToStaticMarkup`, so the
 * fallback is what comes back - the absence of the denial panel is the signal
 * that the gate let the render through, and the page's own contents are not
 * this file's business.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import theme from './theme/horizon'
import { AuthStatus } from './core/types/auth.types'
import type { Permission } from './core/authorization/authorization'
import Routes from './Routes'

const auth = vi.hoisted(() => ({
  status: 'authenticated' as string,
  user: null as unknown,
}))

vi.mock('./context/AuthContext', () => ({
  useAuth: () => auth,
}))

const DENIAL = 'This workspace is not available to your account'

const MEMBER: Permission[] = ['profile:manage:self', 'comments:participate']
const AUTHOR: Permission[] = [...MEMBER, 'content:manage:own', 'analytics:read:own']
const ADMIN: Permission[] = [...AUTHOR, 'roles:assign']
const ADMIN_WITH_TAXONOMY: Permission[] = [...ADMIN, 'taxonomy:manage']

const renderAt = (path: string, permissions: Permission[] | null) => {
  auth.status = permissions === null ? AuthStatus.UNAUTHENTICATED : AuthStatus.AUTHENTICATED
  auth.user =
    permissions === null
      ? null
      : {
          id: 3,
          username: 'reader',
          authorization: { role: 'member', permissions },
        }

  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <ChakraProvider theme={theme}>
        <Routes />
      </ChakraProvider>
    </MemoryRouter>,
  )
}

describe('route permission matrix', () => {
  it.each([
    ['/blog-editor', MEMBER],
    ['/blog-editor/import', MEMBER],
    ['/blog-editor/publish', MEMBER],
    ['/blog-editor/published', MEMBER],
    ['/analytics', MEMBER],
    ['/analytics/blog/7', MEMBER],
    ['/admin/access', AUTHOR],
    ['/admin/topics', AUTHOR],
    ['/admin/topics', ADMIN],
  ])('refuses %s without the permission it requires', (path, permissions) => {
    expect(renderAt(path, permissions)).toContain(DENIAL)
  })

  it.each([
    ['/blog-editor', AUTHOR],
    ['/blog-editor/import', AUTHOR],
    ['/blog-editor/published', AUTHOR],
    ['/analytics', AUTHOR],
    ['/analytics/blog/7', AUTHOR],
    ['/admin/access', ADMIN],
    ['/admin/topics', ADMIN_WITH_TAXONOMY],
  ])('admits %s once the backend returns its permission', (path, permissions) => {
    expect(renderAt(path, permissions)).not.toContain(DENIAL)
  })

  const guestLandsOn = async (path: string) => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    // jsdom has no matchMedia; the lazy login page's loading signal reads it.
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
        }) as unknown as MediaQueryList,
    )
    auth.status = AuthStatus.UNAUTHENTICATED
    auth.user = null
    const Where = () => <output data-testid="where">{useLocation().pathname}</output>
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <ChakraProvider theme={theme}>
            <Routes />
            <Where />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )

    const landed = {
      where: container.querySelector('[data-testid="where"]')?.textContent,
      text: container.textContent ?? '',
    }
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()

    return landed
  }

  it('sends a signed-out visitor from /admin/topics to the login page', async () => {
    const landed = await guestLandsOn('/admin/topics')

    expect(landed.where).toBe('/login')
    expect(landed.text).not.toContain(DENIAL)
  })

  it('guards /blog-editor/import behind content:manage:own', async () => {
    // A route that does not exist would leave the guest where they are; this one sends them to sign in.
    const landed = await guestLandsOn('/blog-editor/import')

    expect(landed.where).toBe('/login')
    expect(renderAt('/blog-editor/import', MEMBER)).toContain(DENIAL)
    expect(renderAt('/blog-editor/import', AUTHOR)).not.toContain(DENIAL)
  })

  it('guards /notifications behind sign-in', async () => {
    const landed = await guestLandsOn('/notifications')

    expect(landed.where).toBe('/login')
    // Sign-in is the whole requirement: a member with no other permission gets in.
    expect(renderAt('/notifications', MEMBER)).not.toContain(DENIAL)
  })

  it('guards /profile/:username/ai-agents behind sign-in', async () => {
    const landed = await guestLandsOn('/profile/reader/ai-agents')

    expect(landed.where).toBe('/login')
    // Sign-in is the whole requirement: connecting an agent is open to every role.
    expect(renderAt('/profile/reader/ai-agents', MEMBER)).not.toContain(DENIAL)
  })

  it.each(['/profile/reader', '/profile/reader/blog/7'])(
    'keeps %s available to a member, whose profile is their own',
    (path) => {
      expect(renderAt(path, MEMBER)).not.toContain(DENIAL)
    },
  )

  it.each(['/', '/blog', '/series', '/about'])(
    'renders the public route %s with no authorization context at all',
    (path) => {
      expect(renderAt(path, null)).not.toContain(DENIAL)
    },
  )
})

// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthStatus } from '../../../core/types/auth.types'
import theme from '../../../theme/horizon'
import { followStore } from '../../follow/followStore'
import type { AuthorArchiveUser } from '../authors.types'
import AuthorArchiveHero from './AuthorArchiveHero'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 2 },
  status: AuthStatus.AUTHENTICATED,
}

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => auth,
}))

const api = vi.hoisted(() => ({
  followApi: { getFollowState: vi.fn(), follow: vi.fn(), unfollow: vi.fn() },
}))

vi.mock('../../follow/follow.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../follow/follow.api')>()),
  followApi: api.followApi,
}))

const invalidate = vi.hoisted(() => vi.fn())
vi.mock('../../../core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../core')>()),
  getBlogService: () => ({ invalidatePublicAuthorProfile: invalidate }),
}))

const author = (extra: Partial<AuthorArchiveUser> = {}): AuthorArchiveUser => ({
  id: 9,
  name: 'Ada Writer',
  follower_count: 1204,
  ...extra,
})

let container: HTMLDivElement
let root: Root

const mount = async (user: AuthorArchiveUser) =>
  act(async () =>
    root.render(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <AuthorArchiveHero author={user} totalPosts={3} />
        </MemoryRouter>
      </ChakraProvider>,
    ),
  )

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  auth.user = { id: 2 }
  auth.status = AuthStatus.AUTHENTICATED
  api.followApi.getFollowState
    .mockReset()
    .mockResolvedValue({ user_id: 9, following: false, follower_count: 1204 })
  api.followApi.follow
    .mockReset()
    .mockResolvedValue({ user_id: 9, following: true, follower_count: 1300 })
  invalidate.mockReset()
  followStore.reset()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  followStore.bindViewer(null)
})

describe('AuthorArchiveHero followers', () => {
  it('shows Followers from follower_count', async () => {
    await mount(author())

    expect(container.textContent).toContain('Followers')
    expect(container.textContent).toContain('1,204')
    expect(container.textContent).toContain('Published')
  })

  it('omits Followers when the backend sends none', async () => {
    api.followApi.getFollowState.mockRejectedValue(new Error('older backend'))
    await mount(author({ follower_count: undefined }))

    expect(container.textContent).not.toContain('Followers')
    expect(container.textContent).toContain('Published')
  })

  it('shows the store count after a follow', async () => {
    await mount(author())

    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Follow Ada Writer"]')?.click(),
    )

    expect(container.textContent).toContain('1,300')
    expect(container.textContent).not.toContain('1,204')
    expect(invalidate).toHaveBeenCalledWith('9')
  })

  it('puts Follow before Browse all blogs', async () => {
    await mount(author())

    const html = container.innerHTML
    expect(html.indexOf('Follow Ada Writer')).toBeGreaterThan(-1)
    expect(html.indexOf('Follow Ada Writer')).toBeLessThan(html.indexOf('Browse all blogs'))
  })

  it('hides Follow on your own author page', async () => {
    auth.user = { id: 9 }
    await mount(author())

    expect(container.querySelector('button[aria-pressed]')).toBeNull()
    expect(container.textContent).toContain('Browse all blogs')
    expect(api.followApi.getFollowState).not.toHaveBeenCalled()
  })

  it('shows the sign-in link to a guest and sends no GET', async () => {
    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    await mount(author())

    expect(container.querySelector('a[href="/login"]')).not.toBeNull()
    expect(api.followApi.getFollowState).not.toHaveBeenCalled()
  })
})

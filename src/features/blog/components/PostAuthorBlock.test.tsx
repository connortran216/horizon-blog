import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthStatus } from '../../../core/types/auth.types'
import theme from '../../../theme/horizon'
import type { PostAuthorBlockData } from '../usePostAuthorBlock'
import PostAuthorBlock from './PostAuthorBlock'

const auth: {
  user: { id: number; authorization?: { permissions: string[] } } | null
  status: AuthStatus
} = { user: { id: 2 }, status: AuthStatus.AUTHENTICATED }

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))

const post = (id: number, title: string) => ({
  id: String(id),
  title,
  excerpt: `Excerpt of ${title}`,
  author: { id: 7, username: 'Ada' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  tags: [],
  status: 'published',
  slug: String(id),
})

const data = (extra: Partial<PostAuthorBlockData> = {}): PostAuthorBlockData =>
  ({
    profile: { id: 7, name: 'Ada Writer', bio: 'Writes about databases.', follower_count: 1204 },
    profileStatus: 'ready',
    otherPosts: [post(11, 'First other post'), post(12, 'Second other post')],
    postsStatus: 'ready',
    ...extra,
  }) as PostAuthorBlockData

const render = (props: { data?: PostAuthorBlockData; authorId?: number } = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ChakraProvider theme={theme}>
        <PostAuthorBlock
          authorId={props.authorId ?? 7}
          ownerName="Ada"
          authorPath="/authors/ada-writer-code"
          data={props.data ?? data()}
        />
      </ChakraProvider>
    </MemoryRouter>,
  )

beforeEach(() => {
  auth.user = { id: 2 }
  auth.status = AuthStatus.AUTHENTICATED
})

describe('PostAuthorBlock', () => {
  it('renders name, bio, count, Follow and two posts', () => {
    const markup = render()

    expect(markup).toContain('Written by')
    expect(markup).toContain('Ada Writer')
    expect(markup).toContain('Writes about databases.')
    expect(markup).toContain('1,204 followers')
    expect(markup).toContain('aria-label="Follow Ada Writer"')
    expect(markup).toContain('More from Ada Writer')
    expect(markup).toContain('First other post')
    expect(markup).toContain('Second other post')
    expect(markup).toContain('href="/authors/ada-writer-code"')
  })

  it('omits Follow on your own post but keeps the write line', () => {
    auth.user = { id: 7 }
    const markup = render()

    expect(markup).not.toContain('aria-label="Follow Ada Writer"')
    expect(markup).toContain('Write on Horizon')
    expect(markup).toContain('Ada Writer')
  })

  it('sends writers to the editor and others to /write', () => {
    expect(render()).toContain('href="/write"')

    auth.user = { id: 2, authorization: { permissions: ['content:manage:own'] } }
    expect(render()).toContain('href="/blog-editor"')

    auth.user = null
    auth.status = AuthStatus.UNAUTHENTICATED
    expect(render()).toContain('href="/write"')
  })

  it('omits the count when the backend sends none', () => {
    const markup = render({
      data: data({ profile: { id: 7, name: 'Ada Writer', bio: 'Bio' } }),
    })

    expect(markup).not.toContain('follower')
  })

  it('renders the owner fallback without bio', () => {
    const markup = render({
      data: data({ profile: null, profileStatus: 'failed', otherPosts: [], postsStatus: 'failed' }),
    })

    expect(markup).toContain('>Ada<')
    expect(markup).not.toContain('More from')
    expect(markup).toContain('Write on Horizon')
  })

  it('hides bio, count and posts when the profile fails even if the posts loaded', () => {
    const markup = render({ data: data({ profile: null, profileStatus: 'failed' }) })

    expect(markup).toContain('>Ada<')
    expect(markup).not.toContain('follower')
    expect(markup).not.toContain('More from')
    expect(markup).not.toContain('First other post')
    expect(markup).toContain('aria-label="Follow Ada"')
  })

  it('labels the section by the author heading', () => {
    const markup = render()
    const labelledBy = /<section[^>]*aria-labelledby="([^"]+)"/.exec(markup)?.[1]

    expect(labelledBy).toBeTruthy()
    expect(markup).toMatch(new RegExp(`<h2[^>]*id="${labelledBy}"`))
  })

  it('shows skeletons while the profile and posts load', () => {
    const markup = render({
      data: data({
        profile: null,
        profileStatus: 'loading',
        otherPosts: [],
        postsStatus: 'loading',
      }),
    })

    expect(markup).toContain('Ada')
    expect(markup).not.toContain('Writes about')
    expect(markup).toContain('aria-busy')
  })
})

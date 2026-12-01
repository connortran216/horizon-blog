// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { usePostAuthorBlock, type PostAuthorBlockData } from './usePostAuthorBlock'

const service = vi.hoisted(() => ({
  getPublicAuthorProfile: vi.fn(),
  getPublicAuthorPosts: vi.fn(),
}))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

let container: HTMLDivElement
let root: Root
let latest: PostAuthorBlockData

const Probe = ({ enabled = true, authorId = 7 }: { enabled?: boolean; authorId?: number }) => {
  latest = usePostAuthorBlock({ authorId, currentPostId: 1, enabled })
  return null
}

const mount = (props: { enabled?: boolean; authorId?: number } = {}) =>
  act(async () => root.render(<Probe {...props} />))

const posts = { posts: [{ id: '1' }, { id: '2' }, { id: '3' }], page: 1, limit: 3, total: 3 }

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  service.getPublicAuthorProfile.mockReset().mockResolvedValue({ id: 7, name: 'Ada', bio: 'Hi' })
  service.getPublicAuthorPosts.mockReset().mockResolvedValue(posts)
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('usePostAuthorBlock', () => {
  it('loads profile and posts once the article is ready', async () => {
    await mount({ enabled: false })
    expect(service.getPublicAuthorProfile).not.toHaveBeenCalled()

    await mount({ enabled: true })

    expect(service.getPublicAuthorProfile).toHaveBeenCalledWith('7')
    expect(service.getPublicAuthorPosts).toHaveBeenCalledWith('7', 1, 3)
    expect(latest.profile).toEqual({ id: 7, name: 'Ada', bio: 'Hi' })
    expect(latest.otherPosts.map((post) => post.id)).toEqual(['2', '3'])
    expect(latest.profileStatus).toBe('ready')
    expect(latest.postsStatus).toBe('ready')
  })

  it('keeps the owner fallback when the profile fails', async () => {
    service.getPublicAuthorProfile.mockRejectedValue(new Error('down'))

    await mount()

    expect(latest.profile).toBeNull()
    expect(latest.profileStatus).toBe('failed')
    expect(latest.postsStatus).toBe('ready')
  })

  it('hides the list when posts fail', async () => {
    service.getPublicAuthorPosts.mockRejectedValue(new Error('down'))

    await mount()

    expect(latest.otherPosts).toEqual([])
    expect(latest.postsStatus).toBe('failed')
    expect(latest.profileStatus).toBe('ready')
  })

  it('sends no request for an out-of-range author id', async () => {
    await mount({ authorId: 2_147_483_648 })

    expect(service.getPublicAuthorProfile).not.toHaveBeenCalled()
    expect(latest.profileStatus).toBe('idle')
  })

  it('ignores an answer for a previous author after the author changed', async () => {
    let resolveSeven!: (value: unknown) => void
    service.getPublicAuthorProfile.mockImplementation((id: string) =>
      id === '7'
        ? new Promise((resolve) => {
            resolveSeven = resolve
          })
        : Promise.resolve({ id: 8, name: 'Grace' }),
    )

    await mount({ authorId: 7 })
    await mount({ authorId: 8 })
    await act(async () => resolveSeven({ id: 7, name: 'Late Ada' }))

    expect(latest.profile).toEqual({ id: 8, name: 'Grace' })
  })

  it('ignores answers after unmount', async () => {
    let resolveProfile!: (value: unknown) => void
    service.getPublicAuthorProfile.mockReturnValue(
      new Promise((resolve) => {
        resolveProfile = resolve
      }),
    )
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await mount()
    act(() => root.unmount())
    await act(async () => resolveProfile({ id: 7, name: 'Late' }))

    expect(latest.profile).toBeNull()
    expect(error).not.toHaveBeenCalled()
    root = createRoot(container)
    error.mockRestore()
  })
})

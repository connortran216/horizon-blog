// @vitest-environment jsdom

/**
 * How `/authors/:authorName` turns a URL into an author: the code alone names
 * the author, a wrong name part or an old form redirects to the canonical path,
 * and a decoded id is only a candidate (a legacy slug can decode by accident).
 */

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core'
import { useAuthorArchive } from './useAuthorArchive'

const service = vi.hoisted(() => ({
  getPublicAuthorProfile: vi.fn(),
  getPublicAuthorPosts: vi.fn(),
  resolveAuthorIdBySlug: vi.fn(),
}))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

// `abrahamsen` decodes as an author code by accident, to an id far above the
// database's int4 range. The backend answers 500 for such an id, so it must never
// be requested.
const OUT_OF_RANGE_ID = '62897548942388'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

let latest: ReturnType<typeof useAuthorArchive>
let currentLocation = ''
let visited: string[] = []
let goTo: (path: string) => void = () => undefined

const Probe = () => {
  latest = useAuthorArchive(6)
  const location = useLocation()
  goTo = useNavigate()
  currentLocation = `${location.pathname}${location.search}${location.hash}`
  if (visited[visited.length - 1] !== currentLocation) visited.push(currentLocation)
  return null
}

let container: HTMLDivElement
let root: Root

const settle = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const open = async (path: string) => {
  visited = []
  await act(async () => {
    root.render(
      <MemoryRouter key={path} initialEntries={[path]}>
        <Routes>
          <Route path="/authors/:authorName" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    )
  })
  await settle()
}

const postsPage = { posts: [], page: 1, limit: 6, total: 0 }

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  Object.values(service).forEach((mock) => mock.mockReset())
  service.getPublicAuthorProfile.mockImplementation(async (id: string) => ({
    id: Number(id),
    name: 'Connor Tran',
  }))
  service.getPublicAuthorPosts.mockResolvedValue(postsPage)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('useAuthorArchive routing', () => {
  it('loads the author named by the code', async () => {
    await open('/authors/connor-tran-aa1K2Lroie')

    expect(service.getPublicAuthorProfile).toHaveBeenCalledWith('1')
    expect(latest.archive?.user.name).toBe('Connor Tran')
    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie')
  })

  it('redirects a wrong name part to the canonical path', async () => {
    await open('/authors/old-name-aa1K2Lroie')

    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie')
    expect(service.getPublicAuthorProfile).toHaveBeenCalledTimes(1)
  })

  it('redirects a legacy slug', async () => {
    service.resolveAuthorIdBySlug.mockResolvedValue('1')

    await open('/authors/connor-tran')

    expect(service.resolveAuthorIdBySlug).toHaveBeenCalledWith('connor-tran')
    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie')
  })

  it('redirects a legacy numeric id', async () => {
    await open('/authors/1')

    expect(service.getPublicAuthorProfile).toHaveBeenCalledWith('1')
    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie')
  })

  it('keeps the hash on redirect', async () => {
    await open('/authors/1?page=2#posts')

    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie?page=2#posts')
  })

  it('never builds a path from one author name and another author code when the route changes', async () => {
    service.getPublicAuthorProfile.mockImplementation(async (id: string) => ({
      id: Number(id),
      name: id === '1' ? 'Connor Tran' : 'Ada Lovelace',
    }))
    await open('/authors/connor-tran-aa1K2Lroie')

    await act(async () => {
      goTo('/authors/ada-lovelace-aKEBcbbuWx')
    })
    await settle()

    expect(visited.filter((path) => path.includes('connor-tran-aKEBcbbuWx'))).toEqual([])
    expect(currentLocation).toBe('/authors/ada-lovelace-aKEBcbbuWx')
    expect(latest.archive?.user.name).toBe('Ada Lovelace')
  })

  it('keeps ?page on redirect', async () => {
    await open('/authors/1?page=2')

    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie?page=2')
    expect(service.getPublicAuthorPosts).toHaveBeenCalledWith('1', 2, 6)
  })

  it('resolves a legacy slug whose last word decodes out of range through the slug path', async () => {
    service.resolveAuthorIdBySlug.mockResolvedValue('5')
    service.getPublicAuthorProfile.mockImplementation(async (id: string) => {
      if (id === OUT_OF_RANGE_ID) throw new ApiError('Server error', 500)
      return { id: Number(id), name: 'Peter Abrahamsen' }
    })

    await open('/authors/peter-abrahamsen')

    expect(service.getPublicAuthorProfile).not.toHaveBeenCalledWith(OUT_OF_RANGE_ID)
    expect(service.getPublicAuthorPosts).not.toHaveBeenCalledWith(
      OUT_OF_RANGE_ID,
      expect.anything(),
      expect.anything(),
    )
    expect(service.resolveAuthorIdBySlug).toHaveBeenCalledWith('peter-abrahamsen')
    expect(latest.pageErrorState).toBeNull()
    expect(latest.archive?.user.id).toBe(5)
    expect(currentLocation).toMatch(/^\/authors\/peter-abrahamsen-a[0-9A-Za-z]{9}$/)
  })

  it('shows not found for an unknown author', async () => {
    service.resolveAuthorIdBySlug.mockRejectedValue(new ApiError('Author not found', 404))

    await open('/authors/nobody')

    expect(latest.archive).toBeNull()
    expect(latest.pageErrorState).toMatchObject({ statusCode: 404, title: 'Author not found' })
  })

  it('shows not found for an unknown author code', async () => {
    service.getPublicAuthorProfile.mockRejectedValue(new ApiError('Not found', 404))
    service.resolveAuthorIdBySlug.mockRejectedValue(new ApiError('Author not found', 404))

    await open('/authors/connor-tran-aa1K2Lroie')

    expect(latest.archive).toBeNull()
    expect(latest.pageErrorState).toMatchObject({ statusCode: 404 })
    expect(currentLocation).toBe('/authors/connor-tran-aa1K2Lroie')
  })

  it('shows not found for a segment that is not an author route', async () => {
    await open('/authors/Not_An_Author')

    expect(service.getPublicAuthorProfile).not.toHaveBeenCalled()
    expect(latest.pageErrorState).toMatchObject({ statusCode: 404, title: 'Author not found' })
    expect(latest.profileLoading).toBe(false)
  })

  it('requests summaries for the resolved id and page', async () => {
    await open('/authors/connor-tran-aa1K2Lroie?page=3')

    expect(service.getPublicAuthorPosts).toHaveBeenCalledWith('1', 3, 6)
  })

  it('opens each of two same-name authors by code', async () => {
    await open('/authors/connor-tran-aa1K2Lroie')
    expect(latest.archive?.user.id).toBe(1)

    await open('/authors/connor-tran-aKEBcbbuWx')
    expect(service.getPublicAuthorProfile).toHaveBeenLastCalledWith('2')
    expect(latest.archive?.user.id).toBe(2)
    expect(currentLocation).toBe('/authors/connor-tran-aKEBcbbuWx')
  })
})

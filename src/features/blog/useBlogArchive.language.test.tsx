// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  LanguagePriorityProvider,
  useLanguagePriority,
} from '../../context/LanguagePriorityContext'
import { useBlogArchive } from './useBlogArchive'

const service = vi.hoisted(() => ({
  getPublishedArchivePosts: vi.fn(),
  getPopularTags: vi.fn(),
}))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

let setPriority: ReturnType<typeof useLanguagePriority>['setPriority']

const Probe = () => {
  setPriority = useLanguagePriority().setPriority
  const { page, languageDivider } = useBlogArchive(10)
  const { search } = useLocation()
  return (
    <output>
      {`${search}|page=${page}|${languageDivider.kind}`}
    </output>
  )
}

describe('useBlogArchive language order', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    service.getPublishedArchivePosts.mockReset().mockResolvedValue({
      posts: [],
      page: 1,
      limit: 10,
      total: 0,
      languagePriority: 'both',
      grouped: true,
    })
    service.getPopularTags.mockReset().mockResolvedValue([])
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

  it('returns to page 1 when the preference changes', async () => {
    await act(async () =>
      root.render(
        <LanguagePriorityProvider>
          <MemoryRouter initialEntries={['/blog?page=3&tags=react']}>
            <Probe />
          </MemoryRouter>
        </LanguagePriorityProvider>,
      ),
    )
    await settle()
    expect(container.textContent).toContain('page=3')
    service.getPublishedArchivePosts.mockClear()

    await act(async () => setPriority('vi'))
    await settle()

    expect(container.textContent).toContain('page=1')
    expect(container.textContent).not.toContain('page=3')
    expect(container.textContent).toContain('tags=react')
    // One request, for page 1 with the new order: none for page 3.
    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(service.getPublishedArchivePosts).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, languagePriority: 'vi' }),
    )
  })

  it('refetches without touching the URL when already on page 1', async () => {
    await act(async () =>
      root.render(
        <LanguagePriorityProvider>
          <MemoryRouter initialEntries={['/blog']}>
            <Probe />
          </MemoryRouter>
        </LanguagePriorityProvider>,
      ),
    )
    await settle()
    service.getPublishedArchivePosts.mockClear()

    await act(async () => setPriority('en'))
    await settle()

    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(service.getPublishedArchivePosts).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, languagePriority: 'en' }),
    )
  })
})

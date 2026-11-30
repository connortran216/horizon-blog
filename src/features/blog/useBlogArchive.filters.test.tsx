// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useBlogArchive } from './useBlogArchive'

const service = vi.hoisted(() => ({
  getPublishedArchivePosts: vi.fn(),
  getPopularTags: vi.fn(),
}))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

type Archive = ReturnType<typeof useBlogArchive>
let archive: Archive
/** Every commit's language filter and divider, to see the one commit between a URL change and its request. */
let commits: Array<{ language: string | undefined; divider: Archive['languageDivider'] }> = []

let archiveEnabled = true

const Probe = () => {
  archive = useBlogArchive(10, { enabled: archiveEnabled })
  commits.push({ language: archive.language, divider: archive.languageDivider })
  const { pathname, search } = useLocation()
  return <output>{`${pathname}${search}`}</output>
}

describe('useBlogArchive filters', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    commits = []
    archiveEnabled = true
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    service.getPublishedArchivePosts.mockReset().mockResolvedValue({
      posts: [],
      page: 1,
      limit: 10,
      total: 0,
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

  const open = async (path: string) => {
    await act(async () =>
      root.render(
        <MemoryRouter key={path} initialEntries={[path]}>
          <Probe />
        </MemoryRouter>,
      ),
    )
    await settle()
  }

  const location = () => container.textContent
  const lastOptions = () => {
    const { calls } = service.getPublishedArchivePosts.mock
    return calls[calls.length - 1][0]
  }

  it('sends topic, language and sort without a search', async () => {
    await open('/blog?topic=engineering&language=vi&sort=most_read&page=2')

    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(lastOptions()).toMatchObject({
      topic: 'engineering',
      language: 'vi',
      sort: 'most_read',
      page: 2,
    })
    expect(archive.hasActiveFilters).toBe(true)
    expect(archive.sortApplies).toBe(true)
    expect(archive.languageDivider).toEqual({ kind: 'none' })
  })

  it('sends topic and language but not sort with a search', async () => {
    await open('/blog?q=indexes&topic=engineering&language=en&sort=most_read')

    expect(lastOptions()).toMatchObject({ q: 'indexes', topic: 'engineering', language: 'en' })
    expect(lastOptions().sort).toBeUndefined()
    expect(archive.sort).toBe('most_read') // stays in the URL and in the control
    expect(archive.sortApplies).toBe(false)
    expect(location()).toContain('sort=most_read')

    await open('/blog?tags=react&sort=most_read')
    expect(lastOptions().sort).toBeUndefined()
    expect(archive.sortApplies).toBe(false)
  })

  it('removes an invalid language from the URL and does not send it', async () => {
    await open('/blog?language=fr&sort=popular&topic=Bad%20Slug&tags=react')

    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    const options = lastOptions()
    expect(options.language).toBeUndefined()
    expect(options.sort).toBeUndefined()
    expect(options.topic).toBeUndefined()
    expect(options.tags).toEqual(['react'])
    expect(location()).toBe('/blog?tags=react')
  })

  it('never sends an empty value', async () => {
    await open('/blog?topic=&language=&sort=')

    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(lastOptions()).toMatchObject({ topic: undefined, language: undefined })
    expect(location()).toBe('/blog')
  })

  it('writes a choice to the URL, omits defaults and clears the page', async () => {
    await open('/blog?page=3&q=x')

    await act(async () => archive.setTopic('engineering'))
    await settle()
    expect(location()).toBe('/blog?q=x&topic=engineering')

    await act(async () => archive.setLanguage('vi'))
    await act(async () => archive.setSort('most_read'))
    await settle()
    expect(location()).toContain('language=vi')
    expect(location()).toContain('sort=most_read')

    await act(async () => archive.setSort('latest'))
    await act(async () => archive.setTopic(undefined))
    await settle()
    expect(location()).toBe('/blog?q=x&language=vi')
    expect(archive.page).toBe(1)
  })

  it('removes one facet with its chip', async () => {
    await open('/blog?topic=engineering&language=vi')

    await act(async () => archive.removeFacet('topic'))
    await settle()

    expect(location()).toBe('/blog?language=vi')
  })

  it('clears every filter with Clear all', async () => {
    await open('/blog?q=x&tags=react&topic=engineering&language=vi&sort=most_read&page=2')

    await act(async () => archive.clearAllFilters())
    await settle()

    expect(location()).toBe('/blog')
    expect(lastOptions()).toMatchObject({ topic: undefined, language: undefined, sort: 'latest' })
    expect(archive.hasActiveFilters).toBe(false)
  })

  it('reports the applied sort from the response', async () => {
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [],
      page: 1,
      limit: 10,
      total: 0,
      grouped: true,
      sort: 'latest',
    })

    await open('/blog?sort=most_read')

    expect(archive.sort).toBe('most_read')
    expect(archive.appliedSort).toBe('latest')
  })

  it('draws no language divider under a language filter', async () => {
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [
        { id: '1', language: 'vi' },
        { id: '2', language: 'en' },
      ],
      page: 1,
      limit: 10,
      total: 2,
      grouped: true,
      languagePriority: 'vi',
    })

    await open('/blog?language=vi')
    expect(archive.languageDivider).toEqual({ kind: 'none' })

    await open('/blog')
    expect(archive.languageDivider).toMatchObject({ kind: 'divider', index: 1 })
  })

  it('draws no divider or notice for a list loaded under a language filter once the filter is gone', async () => {
    service.getPublishedArchivePosts.mockResolvedValue({
      posts: [
        { id: '1', language: 'vi' },
        { id: '2', language: 'vi' },
      ],
      page: 1,
      limit: 10,
      total: 2,
      grouped: true,
      languagePriority: 'en',
    })
    await open('/blog?language=vi')

    let release: (value: unknown) => void = () => undefined
    service.getPublishedArchivePosts.mockReturnValue(
      new Promise((resolve) => {
        release = resolve
      }),
    )
    commits = []
    await act(async () => archive.setLanguage(undefined))

    // The URL is unfiltered, the posts are still the filtered ones: no commit may call that a notice.
    expect(commits.length).toBeGreaterThan(0)
    expect(commits.every((commit) => commit.divider.kind === 'none')).toBe(true)

    await act(async () => {
      release({
        posts: [
          { id: '3', language: 'vi' },
          { id: '4', language: 'vi' },
        ],
        page: 1,
        limit: 10,
        total: 2,
        grouped: true,
        languagePriority: 'en',
      })
    })
    expect(archive.languageDivider).toEqual({ kind: 'notice', language: 'en' })
  })

  it('sends no request and writes no URL while disabled', async () => {
    archiveEnabled = false
    await open('/blog?language=fr&sort=popular&q=go&page=3')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450))
    })

    expect(service.getPublishedArchivePosts).not.toHaveBeenCalled()
    expect(service.getPopularTags).not.toHaveBeenCalled()
    expect(location()).toBe('/blog?language=fr&sort=popular&q=go&page=3')

    // Back on Latest the same hook strips the invalid filters and asks once.
    archiveEnabled = true
    await open('/blog?language=fr&sort=popular&q=go&page=3')

    expect(service.getPublishedArchivePosts).toHaveBeenCalledTimes(1)
    expect(service.getPopularTags).toHaveBeenCalledTimes(1)
    expect(location()).toBe('/blog?q=go&page=3')
  })

  it('does not reset the page when the language order changes while disabled', async () => {
    archiveEnabled = false
    await open('/blog?feed=for-you&page=3')
    await act(async () => {
      window.localStorage.setItem('horizon_blog_language_priority', 'vi')
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'horizon_blog_language_priority', newValue: 'vi' }),
      )
    })
    await settle()

    expect(location()).toBe('/blog?feed=for-you&page=3')
  })
})

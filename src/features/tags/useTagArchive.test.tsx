// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useTagArchive } from './useTagArchive'

const service = vi.hoisted(() => ({ getPublishedTagPosts: vi.fn() }))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

type Archive = ReturnType<typeof useTagArchive>
let archive: Archive
/** Every commit's divider, to see the one between a page change and its response. */
let dividers: Array<Archive['languageDivider']> = []
let container: HTMLDivElement
let root: Root

const Harness = () => {
  archive = useTagArchive(10)
  dividers.push(archive.languageDivider)
  return null
}

const post = (id: string, language: 'en' | 'vi') => ({
  id,
  language,
  tags: [{ name: 'react' }],
})

const page = (pageNumber: number, posts: ReturnType<typeof post>[]) => ({
  posts,
  page: pageNumber,
  limit: 10,
  total: 20,
  languagePriority: 'vi',
  grouped: true,
})

beforeEach(() => {
  dividers = []
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('useTagArchive language divider', () => {
  it('keeps judging the loaded page by its own page number while the next page loads', async () => {
    // Page 1 holds only English posts under a Vietnamese order: the notice.
    service.getPublishedTagPosts.mockResolvedValue(page(1, [post('1', 'en'), post('2', 'en')]))
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/tags/react']}>
          <Routes>
            <Route path="/tags/:tag" element={<Harness />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(archive.languageDivider).toEqual({ kind: 'notice', language: 'vi' })

    service.getPublishedTagPosts.mockReturnValue(new Promise(() => undefined))
    dividers = []
    await act(async () => archive.setPage(2))

    expect(archive.page).toBe(2)
    // Page 2 is not loaded yet: the page-1 list must not turn into a page-2 divider.
    expect(dividers.length).toBeGreaterThan(0)
    expect(dividers.some((divider) => divider.kind === 'divider')).toBe(false)
  })
})

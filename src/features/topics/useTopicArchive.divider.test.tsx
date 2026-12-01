// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useTopicArchive } from './useTopicArchive'

const service = vi.hoisted(() => ({ getPublicTopic: vi.fn(), getPublishedTopicPosts: vi.fn() }))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

type Archive = ReturnType<typeof useTopicArchive>
let archive: Archive
/** Every commit's divider, to see the one between a page change and its response. */
let dividers: Array<Archive['languageDivider']> = []
let container: HTMLDivElement
let root: Root

const Harness = () => {
  archive = useTopicArchive(10)
  dividers.push(archive.languageDivider)
  return null
}

const post = (id: string, language: 'en' | 'vi') => ({
  id,
  language,
  topic: { slug: 'engineering', name: 'Engineering' },
})

beforeEach(() => {
  dividers = []
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  service.getPublicTopic.mockReset().mockResolvedValue({
    id: 1,
    slug: 'engineering',
    name: 'Engineering',
    description: '',
    postCount: 20,
    hidden: false,
    topAuthors: [],
  })
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('useTopicArchive language divider', () => {
  it('keeps judging the loaded page by its own page number while the next page loads', async () => {
    service.getPublishedTopicPosts.mockResolvedValue({
      posts: [post('1', 'en'), post('2', 'en')],
      page: 1,
      limit: 10,
      total: 20,
      languagePriority: 'vi',
      grouped: true,
    })
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/topics/engineering']}>
          <Routes>
            <Route path="/topics/:topic" element={<Harness />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(archive.languageDivider).toEqual({ kind: 'notice', language: 'vi' })

    service.getPublishedTopicPosts.mockReturnValue(new Promise(() => undefined))
    dividers = []
    await act(async () => archive.setPage(2))

    expect(archive.page).toBe(2)
    expect(dividers.length).toBeGreaterThan(0)
    expect(dividers.some((divider) => divider.kind === 'divider')).toBe(false)
  })
})

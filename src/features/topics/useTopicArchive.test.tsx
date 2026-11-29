// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useTopicArchive } from './useTopicArchive'

const service = vi.hoisted(() => ({ getPublicTopic: vi.fn(), getPublishedTopicPosts: vi.fn() }))

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => service }
})

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

let container: HTMLDivElement
let root: Root

const Harness = () => {
  const { pathname, search } = useLocation()
  const { slug } = useTopicArchive(10)
  return <output data-testid="out">{`${pathname}${search}|${slug ?? 'none'}`}</output>
}

const open = async (path: string) => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/topics/:topic" element={<Harness />} />
        </Routes>
      </MemoryRouter>,
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  service.getPublicTopic.mockReset().mockResolvedValue({
    id: 1,
    slug: 'engineering',
    name: 'Engineering',
    description: '',
    postCount: 0,
    hidden: false,
    topAuthors: [],
  })
  service.getPublishedTopicPosts
    .mockReset()
    .mockResolvedValue({ posts: [], page: 1, limit: 10, total: 0 })
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('useTopicArchive', () => {
  it('redirects a case variant to the lowercase slug', async () => {
    await open('/topics/Engineering?page=2')

    expect(container.querySelector('output')?.textContent).toBe(
      '/topics/engineering?page=2|engineering',
    )
  })
})

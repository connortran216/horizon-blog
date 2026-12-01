// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import PublishBlogPage from './PublishBlogPage'

const auth = vi.hoisted(() => ({ user: { id: 3, username: 'reader' } }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))

const editor = vi.hoisted(() => ({
  loadEditablePost: vi.fn(),
  publish: vi.fn(),
  schedule: vi.fn(),
}))
vi.mock('../editor-post.service', () => ({ getEditorPostService: () => editor }))

const series = vi.hoisted(() => ({ listOwned: vi.fn(), assignPost: vi.fn() }))
vi.mock('../../series/series.dependencies', () => ({ getSeriesService: () => series }))

const draft = {
  id: 76,
  title: 'Postgres locks',
  content_markdown: 'How row locks behave under load.',
  content_json: '{}',
  status: 'draft',
  user_id: 3,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
}

describe('PublishBlogPage after publishing', () => {
  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    editor.loadEditablePost.mockReset().mockResolvedValue(draft)
    editor.publish.mockReset().mockResolvedValue({ id: '76' })
    editor.schedule.mockReset().mockResolvedValue(draft)
    series.listOwned.mockReset().mockResolvedValue([])
    series.assignPost.mockReset().mockResolvedValue(undefined)
  })

  const run = async (path: string, submitLabel: string) => {
    const Where = () => {
      const location = useLocation()
      return <output data-testid="where">{location.pathname + location.search}</output>
    }
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <ChakraProvider theme={theme}>
            <Routes>
              <Route path="/blog-editor/publish" element={<PublishBlogPage />} />
              <Route path="*" element={null} />
            </Routes>
            <Where />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
    const button = [...container.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes(submitLabel),
    )!
    await act(async () => button.click())
    const where = container.querySelector('[data-testid="where"]')?.textContent
    act(() => root.unmount())
    container.remove()

    return where
  }

  it('lands on the published screen after Publish now', async () => {
    const where = await run('/blog-editor/publish?id=76', 'Publish now')

    expect(editor.publish).toHaveBeenCalledTimes(1)
    expect(where).toBe('/blog-editor/published?id=76')
  })

  it('still goes to the profile after scheduling', async () => {
    const where = await run('/blog-editor/publish?id=76&mode=schedule', 'Schedule this draft')

    expect(editor.schedule).toHaveBeenCalledTimes(1)
    expect(where).toBe('/profile/reader')
  })
})

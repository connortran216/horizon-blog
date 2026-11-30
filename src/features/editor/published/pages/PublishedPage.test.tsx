// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { toPublicPostPath } from '../../../../core'
import type { PublicPostRecord } from '../../../../core/types/blog.types'
import theme from '../../../../theme/horizon'
import PublishedPage, { PublishedView, type PublishedViewProps } from './PublishedPage'

const auth = vi.hoisted(() => ({
  user: {
    id: 3,
    username: 'reader',
    authorization: { role: 'author', permissions: ['content:manage:own'] },
  } as unknown,
}))
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }))

const service = vi.hoisted(() => ({ loadEditablePost: vi.fn() }))
vi.mock('../../editor-post.service', () => ({ getEditorPostService: () => service }))

const post = (patch: Partial<PublicPostRecord> = {}): PublicPostRecord => ({
  id: 76,
  title: 'Postgres locks',
  content_markdown: 'How row locks behave under load.',
  content_json: '{}',
  status: 'published',
  user_id: 3,
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
  ...patch,
})

const view = (patch: Partial<PublishedViewProps> = {}) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <MemoryRouter>
        <PublishedView
          post={post()}
          origin="https://blog.example.test"
          canViewAnalytics
          profilePath="/profile/reader"
          {...patch}
        />
      </MemoryRouter>
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')

describe('PublishedPage', () => {
  it('renders the live heading, link, share and actions', () => {
    const html = view()

    expect(html).toContain('Published')
    expect(html).toMatch(/<h1[^>]*>Your blog is live<\/h1>/)
    expect(html).toContain('Readers can find it now. Share the link, or keep writing.')
    expect(html).toContain('Link to your blog')
    expect(html).toContain(`https://blog.example.test${toPublicPostPath(76)}`)
    expect(html).toContain('Share')
    expect(html).toContain('Preview when shared')
    expect(html).toContain('Postgres locks')
    expect(html).toContain('blog.example.test')
    expect(html).toContain('Networks draw their own cards')
    expect(html).toContain(`href="${toPublicPostPath(76)}"`)
    expect(html).toContain('View your blog')
    expect(html).toContain('href="/analytics/blog/76"')
    expect(html).toContain('See how it does')
    expect(html).toContain('href="/blog-editor"')
    expect(html).toContain('Write another blog')
    expect(html).toContain('href="/profile/reader"')
    expect(html).toContain('Back to your profile')
  })

  it('hides See how it does without analytics permission', () => {
    const html = view({ canViewAnalytics: false })

    expect(html).not.toContain('See how it does')
    expect(html).not.toContain('/analytics/blog/76')
  })

  const renderAt = async (path: string) => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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
              <Route path="/blog-editor/published" element={<PublishedPage />} />
              <Route path="*" element={null} />
            </Routes>
            <Where />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
    const landed = {
      where: container.querySelector('[data-testid="where"]')?.textContent,
      text: container.textContent ?? '',
    }
    act(() => root.unmount())
    container.remove()

    return landed
  }

  beforeEach(() => {
    service.loadEditablePost.mockReset()
  })

  it('shows the screen for a published post of the signed-in owner', async () => {
    service.loadEditablePost.mockResolvedValue(post())
    const landed = await renderAt('/blog-editor/published?id=76')

    expect(service.loadEditablePost).toHaveBeenCalledWith('76', 3)
    expect(landed.where).toBe('/blog-editor/published?id=76')
    expect(landed.text).toContain('Your blog is live')
  })

  it('redirects an unpublished post to the publish page', async () => {
    service.loadEditablePost.mockResolvedValue(post({ status: 'draft' }))
    const landed = await renderAt('/blog-editor/published?id=76')

    expect(landed.where).toBe('/blog-editor/publish?id=76')
  })

  it('falls back to the profile when loading fails', async () => {
    service.loadEditablePost.mockRejectedValue(new Error('nope'))

    expect((await renderAt('/blog-editor/published?id=76')).where).toBe('/profile/reader')
  })

  it('falls back to the profile for a missing or bad id without loading', async () => {
    expect((await renderAt('/blog-editor/published')).where).toBe('/profile/reader')
    expect((await renderAt('/blog-editor/published?id=abc')).where).toBe('/profile/reader')
    expect(service.loadEditablePost).not.toHaveBeenCalled()
  })
})

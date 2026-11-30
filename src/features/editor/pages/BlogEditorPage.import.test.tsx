// @vitest-environment jsdom

/**
 * What the editor does with an import: the entry link for a new draft, and the one-time report
 * handed over in router state. The editor's own post load is the real hook against a faked
 * service, so "without reloading the post" is a count of loads, not a guess.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { ImportReport } from '../../import/import.types'
import BlogEditorPage from './BlogEditorPage'

const auth = vi.hoisted(() => ({
  status: 'authenticated',
  user: { id: 7, username: 'writer', avatar: null },
  refreshUserProfile: () => undefined,
}))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))

const service = vi.hoisted(() => ({ loadEditablePost: vi.fn() }))
vi.mock('../editor-post.service', () => ({ getEditorPostService: () => service }))

vi.mock('../hooks/useAutoSave', () => ({
  useAutoSave: () => ({
    isSaving: false,
    saveStatus: 'saved',
    currentPostId: null,
    permissionLost: false,
    localBackupSnapshot: null,
    saveToBackend: vi.fn(),
    clearLocalStorage: vi.fn(),
  }),
}))
vi.mock('../hooks/useConnectionStatus', () => ({ useConnectionStatus: () => false }))
// The writing surface is Crepe; the banner is the part under test.
vi.mock('../components/EditorWorkspace', () => ({
  default: ({ banner }: { banner?: React.ReactNode }) => <div data-workspace>{banner}</div>,
}))

const report: ImportReport = {
  postId: 41,
  sourceLabel: 'dev.to',
  skipped: [{ sourceUrl: 'https://cdn.example.com/a.png', reason: 'blocked' }],
  skippedCount: 1,
  importedCount: 2,
}

const draft = { id: 41, user_id: 7, title: 'Imported', content_markdown: 'Body', tags: [] }

let location: ReturnType<typeof useLocation>
const Where = () => {
  location = useLocation()
  return null
}

describe('BlogEditorPage import', () => {
  let container: HTMLDivElement
  let root: Root

  const mountAt = async (entry: { pathname: string; search?: string; state?: unknown }) => {
    await act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter initialEntries={[entry]}>
            <BlogEditorPage />
            <Where />
          </MemoryRouter>
        </ChakraProvider>,
      ),
    )
  }
  const text = () => container.textContent ?? ''
  const click = (label: string) =>
    act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((button) => button.textContent === label)
        ?.click()
    })

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
        }) as unknown as MediaQueryList,
    )
    service.loadEditablePost.mockReset().mockResolvedValue(draft)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  it('offers Import a post only for a new draft', async () => {
    await mountAt({ pathname: '/blog-editor' })
    const link = container.querySelector('a[href="/blog-editor/import"]')

    expect(link?.textContent).toContain('Import a post')
    act(() => root.unmount())
    root = createRoot(container)

    await mountAt({ pathname: '/blog-editor', search: '?id=41', state: { authorizedEdit: true } })

    expect(container.querySelector('a[href="/blog-editor/import"]')).toBeNull()
    expect(text()).not.toContain('Import a post')
  })

  it('hides Import a post once text has been typed into a new draft', async () => {
    await mountAt({
      pathname: '/blog-editor',
      state: { blog: { ...draft, id: 0, title: 'Typed so far' } },
    })

    expect(container.textContent).not.toContain('Import a post')
    expect(container.querySelector('a[href="/blog-editor/import"]')).toBeNull()
  })

  it('shows the import report from router state on the draft it is about', async () => {
    await mountAt({
      pathname: '/blog-editor',
      search: '?id=41',
      state: { authorizedEdit: true, importReport: report },
    })

    expect(service.loadEditablePost).toHaveBeenCalledWith('41', 7)
    expect(text()).toContain('Imported as a draft from dev.to')
    expect(text()).toContain('https://cdn.example.com/a.png')
    expect(text()).toContain("The address isn't allowed.")
  })

  it('hides it on Dismiss without reloading the post or touching history state', async () => {
    const state = { authorizedEdit: true, importReport: report }
    await mountAt({ pathname: '/blog-editor', search: '?id=41', state })
    expect(service.loadEditablePost).toHaveBeenCalledTimes(1)

    await click('Dismiss')

    expect(text()).not.toContain('Imported as a draft from dev.to')
    expect(service.loadEditablePost).toHaveBeenCalledTimes(1)
    expect(location.state).toEqual(state)
  })

  it('ignores a malformed importReport', async () => {
    for (const importReport of [
      'dev.to',
      { ...report, postId: '41' },
      { ...report, skipped: 'x' },
      { ...report, sourceLabel: '' },
    ]) {
      await mountAt({
        pathname: '/blog-editor',
        search: '?id=41',
        state: { authorizedEdit: true, importReport },
      })

      expect(text(), JSON.stringify(importReport)).not.toContain('Imported as a draft')
      act(() => root.unmount())
      root = createRoot(container)
    }
  })

  it('ignores a report about another draft', async () => {
    await mountAt({
      pathname: '/blog-editor',
      search: '?id=41',
      state: { authorizedEdit: true, importReport: { ...report, postId: 99 } },
    })

    expect(text()).not.toContain('Imported as a draft')
  })
})

// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { EmbedInsert } from '../../../components/editor/embedInsert'
import BlogEditorPage from './BlogEditorPage'

const insert = vi.fn<(payload: EmbedInsert) => boolean>(() => true)

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ refreshUserProfile: vi.fn(), user: null }),
}))
// The page also reads the location and draws a router link (the import entry), so the
// real router stays and only navigation is replaced.
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => vi.fn(),
}))
vi.mock('@chakra-ui/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@chakra-ui/react')>()),
  useToast: () => vi.fn(),
}))
vi.mock('../hooks/useBlogPost', () => ({
  useBlogPost: () => ({ post: null, isLoading: false, postId: null }),
}))
vi.mock('../hooks/useEditorContent', () => ({
  useEditorContent: () => ({
    title: '',
    contentMarkdown: '',
    contentJSON: '',
    tags: [],
    setTitle: vi.fn(),
    setContentMarkdown: vi.fn(),
    setContentJSON: vi.fn(),
    setTags: vi.fn(),
    handleEditorChange: vi.fn(),
  }),
}))
vi.mock('../hooks/useAutoSave', () => ({
  useAutoSave: () => ({
    currentPostId: null,
    isSaving: false,
    saveStatus: 'idle',
    permissionLost: false,
    validationMessage: null,
    lastSaved: null,
    localBackupSnapshot: null,
    saveToBackend: vi.fn(),
    clearLocalStorage: vi.fn(),
  }),
}))
vi.mock('../hooks/useConnectionStatus', () => ({ useConnectionStatus: () => false }))
vi.mock('../hooks/useDraftRecovery', () => ({
  useDraftRecovery: () => ({
    offersRecovery: false,
    headline: null,
    detail: null,
    backup: null,
    resolve: vi.fn(),
  }),
}))
vi.mock('../components/EditorWorkspace', () => ({
  default: ({
    onRequestEmbed,
  }: {
    onRequestEmbed?: (insertCallback: (payload: EmbedInsert) => boolean) => void
  }) => (
    <button type="button" data-testid="slash-embed" onClick={() => onRequestEmbed?.(insert)}>
      Embed a link
    </button>
  ),
}))
vi.mock('../embeds/components/EmbedLinkDialog', () => ({
  default: ({
    isOpen,
    insert: insertCallback,
    onClose,
  }: {
    isOpen: boolean
    insert: ((payload: EmbedInsert) => boolean) | null
    onClose: () => void
  }) =>
    isOpen ? (
      <div data-testid="embed-dialog">
        <button
          type="button"
          data-testid="insert"
          onClick={() => {
            insertCallback?.({
              type: 'block',
              language: 'youtube',
              text: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            })
            onClose()
          }}
        >
          Insert video
        </button>
      </div>
    ) : null,
}))

describe('BlogEditorPage embed dialog', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    insert.mockClear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const click = (testId: string) =>
    act(async () => {
      container
        .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

  it('opens the embed dialog from the editor request', async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <BlogEditorPage />
        </MemoryRouter>,
      ),
    )

    expect(container.querySelector('[data-testid="embed-dialog"]')).toBeNull()

    await click('slash-embed')

    expect(container.querySelector('[data-testid="embed-dialog"]')).not.toBeNull()
  })

  it("passes the inserted block back to the editor's insert callback", async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <BlogEditorPage />
        </MemoryRouter>,
      ),
    )
    await click('slash-embed')
    await click('insert')

    expect(insert).toHaveBeenCalledWith({
      type: 'block',
      language: 'youtube',
      text: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    })
    expect(container.querySelector('[data-testid="embed-dialog"]')).toBeNull()
  })
})

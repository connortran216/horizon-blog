// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import theme from '../../../theme/horizon'
import type { useImportPost } from '../useImportPost'
import ImportPostPage, { ImportPostView } from './ImportPostPage'

const auth = vi.hoisted(() => ({ status: 'authenticated', user: { id: 1 } }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({ importFromUrl: vi.fn(), importFromMarkdown: vi.fn() }))
vi.mock('../import.api', () => api)

type Model = ReturnType<typeof useImportPost>

const model = (patch: Partial<Model> = {}): Model => ({
  tab: 'link',
  url: '',
  file: null,
  originalUrl: '',
  owned: false,
  phase: 'idle',
  failure: undefined,
  waiting: false,
  inWait: false,
  waitMs: 0,
  stage: 'fetching',
  stageText: 'Fetching the page',
  aborted: false,
  abortedText:
    'Stopped waiting. If the import had already finished, the draft is in your profile under Drafts.',
  ready: false,
  errors: { url: null, file: null, originalUrl: null, owned: null },
  setTab: vi.fn(),
  setUrl: vi.fn(),
  setFile: vi.fn(),
  setOriginalUrl: vi.fn(),
  setOwned: vi.fn(),
  submit: vi.fn(),
  stop: vi.fn(),
  ...patch,
})

const render = (value: Model) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <ImportPostView model={value} />
    </ChakraProvider>,
  )

/** The opening tag of the Import button, the form's only submit button. */
const importTag = (markup: string): string => {
  const end = markup.indexOf('type="submit"')
  const start = markup.lastIndexOf('<button', end)

  return markup.slice(start, markup.indexOf('>', end) + 1)
}

describe('ImportPostView', () => {
  it('renders both tabs, the link field and the ownership checkbox', () => {
    const markup = render(model())

    expect(markup).toContain('Import a post')
    expect(markup).toContain('From a link')
    expect(markup).toContain('From a Markdown file')
    expect(markup).toContain('Article address')
    expect(markup).toMatch(/<input[^>]*type="checkbox"/)
    expect(markup).toContain('I wrote this article and may republish it here.')
  })

  it('renders the file tab with its accept list, its hint and the optional address', () => {
    const markup = render(model({ tab: 'file' }))

    expect(markup).toMatch(/<input[^>]*type="file"[^>]*accept="\.md,\.markdown,\.txt"/)
    expect(markup).toContain('.md, .markdown or .txt, up to 1 MB.')
    expect(markup).toContain('Where it was first published (optional)')
  })

  it('keeps Import focusable: aria-disabled only when it cannot be used, never disabled', () => {
    const blocked = importTag(render(model()))
    const ready = importTag(render(model({ ready: true, owned: true, url: 'https://dev.to/a' })))
    const waiting = importTag(render(model({ waiting: true, phase: 'waiting' })))
    const inWait = importTag(
      render(
        model({
          ready: true,
          owned: true,
          inWait: true,
          waitMs: 300_000,
          phase: 'error',
          failure: {
            kind: 'rate-limited',
            message: 'You can import again in 5 minutes.',
            waitMs: 300_000,
          },
        }),
      ),
    )

    expect(blocked).toContain('aria-disabled="true"')
    expect(blocked).toContain('type="submit"')
    expect(ready).not.toContain('aria-disabled')
    // The design system's own loading state keeps its aria-disabled and aria-busy.
    expect(waiting).toContain('aria-disabled="true"')
    expect(waiting).toContain('aria-busy="true"')
    expect(inWait).toContain('aria-disabled="true"')
    for (const tag of [blocked, ready, waiting, inWait])
      expect(tag).not.toMatch(/\sdisabled(=|\s|>)/)
  })

  it('renders the waiting stage in a mounted status region with Stop waiting', () => {
    const markup = render(
      model({ waiting: true, phase: 'waiting', stageText: 'Bringing the images over' }),
    )

    expect(markup).toMatch(
      /<p[^>]*role="status"[^>]*aria-live="polite"[^>]*>Bringing the images over</,
    )
    expect(markup).toContain('Stop waiting')
    expect(markup).toMatch(/<input[^>]*disabled/)
  })

  it('renders the aborted notice and the draft hint', () => {
    const markup = render(model({ aborted: true, phase: 'aborted' }))

    expect(markup).toContain('Stopped waiting. If the import had already finished')
    expect(markup).not.toContain('Stop waiting<')
  })

  it('renders the 429 wait, the field errors and the page errors', () => {
    expect(
      render(
        model({
          inWait: true,
          phase: 'error',
          failure: {
            kind: 'rate-limited',
            message: 'You can import again in 5 minutes.',
            waitMs: 3e5,
          },
        }),
      ),
    ).toContain('You can import again in 5 minutes.')
    expect(
      render(
        model({ errors: { url: 'Their sentence', file: null, originalUrl: null, owned: null } }),
      ),
    ).toMatch(/role="alert"[^>]*>.*Their sentence/)
    expect(
      render(
        model({
          phase: 'error',
          failure: { kind: 'rejected', message: 'Could not import this address' },
        }),
      ),
    ).toContain('Could not import this address')
    expect(
      render(model({ phase: 'error', failure: { kind: 'forbidden', message: 'x' } })),
    ).toContain('permission')
  })
})

describe('ImportPostPage', () => {
  let container: HTMLDivElement
  let root: Root
  let where: string

  const Where = () => {
    where = useLocation().pathname
    return null
  }
  const q = <T extends Element>(selector: string) => container.querySelector(selector) as T
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const importButton = () => q<HTMLButtonElement>('button[type="submit"]')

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
    api.importFromUrl.mockReset()
    api.importFromMarkdown.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  const mount = () =>
    act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter initialEntries={['/blog-editor/import']}>
            <ImportPostPage />
            <Where />
          </MemoryRouter>
        </ChakraProvider>,
      ),
    )

  it('imports on Enter in the field, moves focus to Stop waiting, and lands in the editor', async () => {
    let resolve: (value: unknown) => void = () => undefined
    api.importFromUrl.mockImplementation(() => new Promise((done) => (resolve = done)))
    await mount()
    await type(q<HTMLInputElement>('input[type="url"]'), 'https://dev.to/me/post')
    await act(async () => q<HTMLInputElement>('input[type="checkbox"]').click())
    expect(importButton().getAttribute('aria-disabled')).toBeNull()

    await act(async () => q<HTMLFormElement>('form').requestSubmit())

    expect(api.importFromUrl).toHaveBeenCalledTimes(1)
    expect(importButton().textContent).toContain('Importing')
    expect(document.activeElement?.textContent).toBe('Stop waiting')
    expect(q('[data-import-stage]').textContent).toBe('Fetching the page')
    expect(q<HTMLInputElement>('input[type="url"]').disabled).toBe(true)

    await act(async () => resolve({ post: { id: 41 }, images: [] }))
    expect(where).toBe('/blog-editor')
  })

  it('ignores Import while something is missing and says what', async () => {
    await mount()
    await type(q<HTMLInputElement>('input[type="url"]'), 'ftp://example.com/a')

    expect(importButton().getAttribute('aria-disabled')).toBe('true')
    expect(q('[role="alert"]').textContent).toContain('Enter a full address')
    await act(async () => importButton().click())

    expect(api.importFromUrl).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Confirm that you wrote this article')
  })

  it('refuses a second import during the 429 wait, from the button and from Enter, and gives focus back', async () => {
    let reject: (error: unknown) => void = () => undefined
    api.importFromUrl.mockImplementation(() => new Promise((_done, fail) => (reject = fail)))
    await mount()
    await type(q<HTMLInputElement>('input[type="url"]'), 'https://dev.to/me/post')
    await act(async () => q<HTMLInputElement>('input[type="checkbox"]').click())
    await act(async () => q<HTMLFormElement>('form').requestSubmit())
    expect(document.activeElement?.textContent).toBe('Stop waiting')
    await act(async () => reject(new ApiError('Too many requests', 429, 300_000)))

    expect(container.textContent).toContain('You can import again in 5 minutes.')
    expect(importButton().getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(importButton())

    await act(async () => importButton().click())
    await act(async () => q<HTMLFormElement>('form').requestSubmit())
    expect(api.importFromUrl).toHaveBeenCalledTimes(1)
  })
})

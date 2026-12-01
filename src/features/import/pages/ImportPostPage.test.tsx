// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import { permissionMessage } from '../../../design-system'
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
  viewerKey: '1',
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

/** Markup as a document, to ask what an attribute really is. */
const dom = (markup: string): HTMLElement => {
  const host = document.createElement('div')
  host.innerHTML = markup

  return host
}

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
    // Inputs lock while waiting and are live otherwise (a checkbox's aria-disabled="false" is not this).
    expect(dom(markup).querySelector<HTMLInputElement>('input[type="url"]')?.disabled).toBe(true)
    expect(
      dom(render(model())).querySelector<HTMLInputElement>('input[type="url"]')?.disabled,
    ).toBe(false)
    expect(markup).not.toContain('Fetching the page')
  })

  it('renders the aborted notice and the draft hint', () => {
    const markup = render(model({ aborted: true, phase: 'aborted' }))

    expect(markup).toContain('Stopped waiting. If the import had already finished')
    expect(markup).not.toContain('Stop waiting<')
  })

  it('renders the wait as a countdown from the time left, not from the first sentence', () => {
    const wait = (waitMs: number, kind: 'rate-limited' | 'busy' = 'rate-limited') =>
      render(
        model({
          inWait: true,
          waitMs,
          phase: 'error',
          failure: { kind, message: 'Said once at the start.', waitMs: 300_000 },
        }),
      )
    const shown = (markup: string) => dom(markup).querySelector('[data-import-wait]')?.textContent

    expect(shown(wait(300_000))).toBe('You can import again in 5 minutes.')
    expect(shown(wait(61_000))).toBe('You can import again in 2 minutes.')
    expect(shown(wait(30_000))).toBe('You can import again in 30 seconds.')
    expect(shown(wait(4000, 'busy'))).toBe('Imports are busy right now. Try again in 4 seconds.')
    // The live region carries the opening sentence only; the countdown itself is not announced.
    const live = dom(wait(30_000)).querySelector('[role="status"]:not([data-import-stage])')
    expect(live?.textContent).toBe('Said once at the start.')
    expect(dom(wait(30_000)).querySelector('[data-import-wait]')?.closest('[aria-live]')).toBeNull()
  })

  it('renders the field errors and the page errors', () => {
    const idle = dom(render(model()))
    expect(idle.querySelector('[role="alert"]')).toBeNull()

    const field = dom(
      render(
        model({ errors: { url: 'Their sentence', file: null, originalUrl: null, owned: null } }),
      ),
    )
    expect(field.querySelector('[role="alert"]')?.textContent).toBe('Their sentence')
    expect(field.querySelector('input[type="url"]')?.getAttribute('aria-invalid')).toBe('true')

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
    ).toContain(permissionMessage('import posts'))
  })
})

describe('the one status region', () => {
  const regions = (value: Model) => dom(render(value)).querySelectorAll('[role="status"]')

  it('is mounted empty before any message and is the only status region', () => {
    const idle = regions(model())

    expect(idle).toHaveLength(1)
    expect(idle[0].textContent).toBe('')
    expect(idle[0].hasAttribute('data-import-status')).toBe(true)
  })

  it('carries each message in the same element: stage, wait opening, stopped', () => {
    const waiting = regions(model({ waiting: true, phase: 'waiting', stageText: 'Almost done.' }))
    const wait = regions(
      model({
        inWait: true,
        waitMs: 30_000,
        phase: 'error',
        failure: { kind: 'rate-limited', message: 'Opening sentence.', waitMs: 30_000 },
      }),
    )
    const stopped = regions(
      model({ aborted: true, phase: 'aborted', abortedText: 'Stopped waiting.' }),
    )

    for (const [found, text] of [
      [waiting, 'Almost done.'],
      [wait, 'Opening sentence.'],
      [stopped, 'Stopped waiting.'],
    ] as const) {
      expect(found).toHaveLength(1)
      expect(found[0].textContent).toBe(text)
    }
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
    expect(q('[data-import-status]').textContent).toBe('Fetching the page')
    expect(q<HTMLInputElement>('input[type="url"]').disabled).toBe(true)

    await act(async () => resolve({ post: { id: 41 }, images: [] }))
    expect(where).toBe('/blog-editor')
  })

  it('clears the file input after reading it, shows the name, and starts over for another viewer', async () => {
    await mount()
    await act(
      async () =>
        Array.from(container.querySelectorAll('button[role="tab"]'))[1] instanceof HTMLElement &&
        (container.querySelectorAll('button[role="tab"]')[1] as HTMLElement).click(),
    )
    const input = q<HTMLInputElement>('input[type="file"]')
    const file = new File(['# Title'], 'My\u202Epost.md', { type: 'text/markdown' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))

    expect(input.value).toBe('')
    expect(q('[data-import-file]').textContent).toContain('My\u202Epost.md')

    auth.user = { id: 2 }
    await mount()

    expect(container.querySelector('[data-import-file]')).toBeNull()
    expect(q<HTMLInputElement>('input[type="file"]')).not.toBe(input)
    auth.user = { id: 1 }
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

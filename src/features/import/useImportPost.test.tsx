// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, ApiTimeoutError } from '../../core/services/api.service'
import { AuthStatus } from '../../core/types/auth.types'
import type { ApiImportResult } from './import.types'
import { ImportResponseError } from './import.logic'
import { useImportPost } from './useImportPost'

const auth: { user: { id: number } | null; status: AuthStatus } = {
  user: { id: 1 },
  status: AuthStatus.AUTHENTICATED,
}
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))

const result = (patch: Partial<ApiImportResult> = {}): ApiImportResult => ({
  post: { id: 41, original_url: 'https://www.dev.to/me/post' } as ApiImportResult['post'],
  images: [
    { source_url: 'https://x.test/a.png', status: 'imported', reason: null, media_id: 1 },
    { source_url: 'https://x.test/b.png', status: 'skipped', reason: 'blocked', media_id: null },
  ],
  ...patch,
})

type Hook = ReturnType<typeof useImportPost>
let latest: Hook
let location: ReturnType<typeof useLocation>

const markdown = (name = 'post.md', size = 20) =>
  new File([new Uint8Array(size).fill(97)], name, { type: 'text/markdown' })

describe('useImportPost', () => {
  let container: HTMLDivElement
  let root: Root
  const api = { importFromUrl: vi.fn(), importFromMarkdown: vi.fn() }

  const Probe = () => {
    latest = useImportPost({ api })
    location = useLocation()
    return null
  }
  const mount = () =>
    act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/blog-editor/import']}>
          <Probe />
        </MemoryRouter>,
      ),
    )
  const fillLink = (url = 'https://dev.to/me/post', owned = true) =>
    act(() => {
      latest.setUrl(url)
      latest.setOwned(owned)
    })
  const fillFile = (file = markdown(), original = '') =>
    act(() => {
      latest.setTab('file')
      latest.setFile(file)
      latest.setOriginalUrl(original)
      latest.setOwned(true)
    })
  const submit = () => act(async () => latest.submit())
  const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    auth.user = { id: 1 }
    api.importFromUrl.mockReset().mockResolvedValue(result())
    api.importFromMarkdown.mockReset().mockResolvedValue(result())
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  it('requires the ownership checkbox', async () => {
    await mount()
    await fillLink('https://dev.to/me/post', false)

    expect(latest.ready).toBe(false)
    await submit()
    expect(api.importFromUrl).not.toHaveBeenCalled()
    expect(latest.errors.owned).toMatch(/Confirm that you wrote/)

    await fillLink('https://dev.to/me/post', true)
    expect(latest.ready).toBe(true)
    await submit()
    expect(api.importFromUrl).toHaveBeenCalledTimes(1)
  })

  it('sends nothing for an invalid link, an invalid file or an invalid original address', async () => {
    await mount()
    await fillLink('javascript:alert(1)')
    expect(latest.errors.url).toBe('Enter a full address starting with https://.')
    await submit()

    await fillFile(markdown('post.html'))
    await submit()
    expect(latest.errors.file).toBe('Choose a .md, .markdown or .txt file.')

    await fillFile(markdown('post.md'), 'ftp://example.com/a')
    expect(latest.errors.originalUrl).not.toBeNull()
    await submit()

    await act(async () => latest.setFile(null))
    await submit()
    expect(latest.errors.file).toBe('Choose a Markdown file to import.')
    expect(api.importFromUrl).not.toHaveBeenCalled()
    expect(api.importFromMarkdown).not.toHaveBeenCalled()
  })

  it('navigates to the editor on the new draft with the report on 201, without the post', async () => {
    await mount()
    await fillLink()
    await submit()

    expect(api.importFromUrl).toHaveBeenCalledWith(
      'https://dev.to/me/post',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(location.pathname).toBe('/blog-editor')
    expect(location.search).toBe('?id=41')
    expect(location.state).toEqual({
      authorizedEdit: true,
      importReport: {
        postId: 41,
        sourceLabel: 'dev.to',
        skipped: [{ sourceUrl: 'https://x.test/b.png', reason: 'blocked' }],
        skippedCount: 1,
        importedCount: 1,
      },
    })
    expect(location.state).not.toHaveProperty('blog')
  })

  it('labels a file import with the file name and sends the original address', async () => {
    await mount()
    await fillFile(markdown('notes.md'), ' https://dev.to/me/post ')
    await submit()

    expect(api.importFromMarkdown).toHaveBeenCalledWith(
      expect.any(File),
      ' https://dev.to/me/post ',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(api.importFromUrl).not.toHaveBeenCalled()
    expect(
      (location.state as { importReport: { sourceLabel: string } }).importReport.sourceLabel,
    ).toBe('notes.md')
  })

  it('sends one request however many times it is asked while waiting', async () => {
    api.importFromUrl.mockImplementation(() => new Promise(() => undefined))
    await mount()
    await fillLink()
    await submit()
    await submit()
    await submit()

    expect(api.importFromUrl).toHaveBeenCalledTimes(1)
    expect(latest.waiting).toBe(true)
  })

  it('moves through the waiting stages as time passes', async () => {
    api.importFromUrl.mockImplementation(() => new Promise(() => undefined))
    await mount()
    await fillLink()
    await submit()
    expect(latest.stageText).toBe('Fetching the page')

    await advance(5000)
    expect(latest.stageText).toBe('Bringing the images over')
    await advance(15_000)
    expect(latest.stageText).toBe('Almost done. Large articles take up to 30 seconds.')
  })

  it('aborts on Stop waiting and never retries', async () => {
    let signal: AbortSignal | undefined
    api.importFromUrl.mockImplementation(
      (_url: string, { signal: given }: { signal: AbortSignal }) => {
        signal = given
        return new Promise((_resolve, reject) =>
          given.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
        )
      },
    )
    await mount()
    await fillLink()
    await submit()
    expect(signal?.aborted).toBe(false)

    await act(async () => latest.stop())

    expect(signal?.aborted).toBe(true)
    expect(latest.phase).toBe('aborted')
    expect(latest.aborted).toBe(true)
    expect(latest.waiting).toBe(false)
    expect(latest.failure).toBeUndefined()
    await advance(120_000)
    expect(api.importFromUrl).toHaveBeenCalledTimes(1)
    expect(location.pathname).toBe('/blog-editor/import')
  })

  it('drops an answer that arrives after Stop waiting', async () => {
    let resolve: (value: ApiImportResult) => void = () => undefined
    api.importFromUrl.mockImplementation(() => new Promise((done) => (resolve = done)))
    await mount()
    await fillLink()
    await submit()
    await act(async () => latest.stop())

    await act(async () => resolve(result()))

    expect(location.pathname).toBe('/blog-editor/import')
    expect(latest.phase).toBe('aborted')
  })

  it('aborts on unmount and sends nothing more', async () => {
    let signal: AbortSignal | undefined
    api.importFromUrl.mockImplementation(
      (_url: string, { signal: given }: { signal: AbortSignal }) => {
        signal = given
        return new Promise(() => undefined)
      },
    )
    await mount()
    await fillLink()
    await submit()
    expect(signal?.aborted).toBe(false)

    act(() => root.unmount())

    expect(signal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
    root = createRoot(container)
  })

  it('shows the server message under the field on 400, 413 and 415, by status', async () => {
    await mount()
    await fillLink()
    api.importFromUrl.mockRejectedValueOnce(new ApiError('Their sentence', 400))
    await submit()
    expect(latest.errors.url).toBe('Their sentence')
    expect(latest.phase).toBe('error')
    expect(latest.failure).toBeUndefined()

    // Editing the field clears the server's sentence.
    await act(async () => latest.setUrl('https://dev.to/me/other'))
    expect(latest.errors.url).toBeNull()
    expect(latest.phase).toBe('idle')

    for (const status of [413, 415]) {
      api.importFromMarkdown.mockRejectedValueOnce(new ApiError(`Sentence ${status}`, status))
      await fillFile()
      await submit()
      expect(latest.errors.file).toBe(`Sentence ${status}`)
      await act(async () => latest.setFile(markdown('again.md')))
    }
  })

  it('shows a 400 on the file route for the form as a whole, and 413 under the file field', async () => {
    await mount()
    await fillFile()
    api.importFromMarkdown.mockRejectedValueOnce(
      new ApiError('original_url must be a public http or https address', 400),
    )
    await submit()

    expect(latest.failure).toEqual({
      kind: 'rejected',
      message: 'original_url must be a public http or https address',
    })
    expect(latest.errors.file).toBeNull()
    expect(latest.errors.originalUrl).toBeNull()

    await act(async () => latest.setFile(markdown('again.md')))
    api.importFromMarkdown.mockRejectedValueOnce(new ApiError('Too big', 413))
    await submit()
    expect(latest.errors.file).toBe('Too big')
    expect(latest.failure).toBeUndefined()
  })

  it('shows the server message for 422 as the page error', async () => {
    await mount()
    await fillLink()
    api.importFromUrl.mockRejectedValueOnce(new ApiError('Could not import this address', 422))
    await submit()

    expect(latest.failure).toEqual({ kind: 'rejected', message: 'Could not import this address' })
    expect(latest.errors.url).toBeNull()
    expect(latest.inWait).toBe(false)
  })

  it('disables Import until the 429 wait ends, from every entry point', async () => {
    await mount()
    await fillLink()
    api.importFromUrl.mockRejectedValueOnce(new ApiError('Too many requests', 429, 300_000))
    await submit()

    expect(latest.inWait).toBe(true)
    expect(latest.failure?.message).toBe('You can import again in 5 minutes.')
    expect(latest.waitMs).toBe(300_000)

    // The button and Enter both call submit(); a switch of tab does not unlock it either.
    await submit()
    await act(async () => latest.setTab('file'))
    await fillFile()
    await submit()
    expect(api.importFromUrl).toHaveBeenCalledTimes(1)
    expect(api.importFromMarkdown).not.toHaveBeenCalled()

    // The wait counts down on screen: the time left falls with the clock.
    await advance(240_000)
    expect(latest.waitMs).toBeGreaterThan(0)
    expect(latest.waitMs).toBeLessThanOrEqual(60_000)
    await advance(59_000)
    expect(latest.inWait).toBe(true)
    await submit()
    expect(api.importFromMarkdown).not.toHaveBeenCalled()

    await advance(2000)
    expect(latest.inWait).toBe(false)
    expect(latest.failure).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
    await submit()
    expect(api.importFromMarkdown).toHaveBeenCalledTimes(1)
  })

  it('waits out a 503 with Retry-After like a 429 and says the imports are busy', async () => {
    await mount()
    await fillLink()
    api.importFromUrl.mockRejectedValueOnce(new ApiError('Imports are busy', 503, 5000))
    await submit()

    expect(latest.inWait).toBe(true)
    expect(latest.failure).toMatchObject({ kind: 'busy' })
    expect(latest.failure?.message).toBe('Imports are busy right now. Try again in 5 seconds.')
    await submit()
    expect(api.importFromUrl).toHaveBeenCalledTimes(1)

    await advance(5000)
    expect(latest.inWait).toBe(false)
    await submit()
    expect(api.importFromUrl).toHaveBeenCalledTimes(2)
  })

  it('shows the timeout copy on status 0 and for a timeout error', async () => {
    await mount()
    await fillLink()
    api.importFromUrl.mockRejectedValueOnce(new ApiTimeoutError(35_000))
    await submit()
    expect(latest.failure).toEqual({
      kind: 'timeout',
      message: 'The import took too long to answer. Check your drafts before trying again.',
    })

    await act(async () => latest.setUrl('https://dev.to/me/two'))
    api.importFromUrl.mockRejectedValueOnce(new ApiError('Network', 0))
    await submit()
    expect(latest.failure?.kind).toBe('timeout')
    expect(latest.inWait).toBe(false)
  })

  it('shows the check-your-drafts text and sends no second request for 502, 504, a cut network and a malformed 201', async () => {
    const check = 'The import took too long to answer. Check your drafts before trying again.'
    const failures = [
      new ApiError('Bad gateway', 502),
      new ApiError('Gateway timeout', 504),
      new TypeError('Failed to fetch'),
      new ImportResponseError(),
    ]
    await mount()
    for (const [index, error] of failures.entries()) {
      await act(async () => latest.setUrl(`https://dev.to/me/${index}`))
      await fillLink(`https://dev.to/me/${index}`)
      api.importFromUrl.mockRejectedValueOnce(error)
      await submit()

      expect(latest.failure?.message, String(error)).toBe(check)
      expect(latest.inWait).toBe(false)
      expect(api.importFromUrl).toHaveBeenCalledTimes(index + 1)
      await advance(120_000)
      expect(api.importFromUrl).toHaveBeenCalledTimes(index + 1)
    }
  })

  it('opens the editor on a draft from a minimal 201', async () => {
    api.importFromUrl.mockResolvedValue({ post: { id: 41 }, images: [] })
    await mount()
    await fillLink()
    await submit()

    expect(location.search).toBe('?id=41')
    expect(location.state).toMatchObject({ importReport: { postId: 41, importedCount: 0 } })
  })

  it('leaves 401 to the session flow and shows permission on 403', async () => {
    await mount()
    await fillLink()
    api.importFromUrl.mockRejectedValueOnce(new ApiError('Unauthorized', 401))
    await submit()
    expect(latest.failure).toBeUndefined()
    expect(latest.phase).toBe('idle')

    api.importFromUrl.mockRejectedValueOnce(new ApiError('Forbidden', 403))
    await submit()
    expect(latest.failure?.kind).toBe('forbidden')
  })

  it("starts from an empty form for another viewer and drops the first one's answer", async () => {
    let resolve: (value: ApiImportResult) => void = () => undefined
    let signal: AbortSignal | undefined
    api.importFromUrl.mockImplementation(
      (_url: string, { signal: given }: { signal: AbortSignal }) => {
        signal = given
        return new Promise((done) => (resolve = done))
      },
    )
    await mount()
    await fillLink()
    await submit()

    auth.user = { id: 2 }
    await mount()

    expect(signal?.aborted).toBe(true)
    expect(latest.url).toBe('')
    expect(latest.owned).toBe(false)
    expect(latest.phase).toBe('idle')
    await act(async () => resolve(result()))
    expect(location.pathname).toBe('/blog-editor/import')
  })
})

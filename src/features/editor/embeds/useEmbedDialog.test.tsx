// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import { useEmbedDialog } from './useEmbedDialog'
import type { LinkPreviewData } from './linkPreview.api'

type Dialog = ReturnType<typeof useEmbedDialog>
let latest: Dialog

const fetchPreview =
  vi.fn<(url: string, options?: { signal?: AbortSignal }) => Promise<LinkPreviewData>>()
const insert = vi.fn(() => true)
const onClose = vi.fn()

const Probe = ({ isOpen }: { isOpen: boolean }) => {
  latest = useEmbedDialog({ isOpen, insert, onClose, fetchPreview })
  return null
}

const preview: LinkPreviewData = {
  url: 'https://dev.to/final/a-post',
  title: '<img src=x onerror=alert(1)>',
  description: 'Short.',
  image_url: 'https://media.dev.to/c.png',
  site_name: 'DEV Community',
}

describe('useEmbedDialog', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    fetchPreview.mockReset()
    insert.mockClear()
    onClose.mockClear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  const mount = (isOpen = true) => act(async () => root.render(<Probe isOpen={isOpen} />))
  const type = (value: string) => act(async () => latest.setValue(value))
  const preview_ = () => act(async () => latest.requestPreview())

  it('inserts a youtube block with the canonical watch url and no request', async () => {
    await mount()
    await type('https://youtu.be/dQw4w9WgXcQ?t=1m30s&list=PL1')
    await preview_()

    expect(fetchPreview).not.toHaveBeenCalled()
    expect(latest.phase).toBe('youtube')

    await act(async () => latest.insertVideo())

    expect(insert).toHaveBeenCalledWith({
      type: 'block',
      language: 'youtube',
      text: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90',
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('inserts a link-card block from the final url', async () => {
    fetchPreview.mockResolvedValue(preview)
    await mount()
    await type('https://dev.to/short')
    await preview_()

    expect(fetchPreview).toHaveBeenCalledWith('https://dev.to/short', expect.anything())
    expect(latest.phase).toBe('card')

    await act(async () => latest.insertCard())

    const payload = (insert.mock.calls[0] as unknown[])[0] as { language: string; text: string }
    expect(payload.language).toBe('link-card')
    expect(JSON.parse(payload.text)).toEqual({
      url: 'https://dev.to/final/a-post',
      title: '<img src=x onerror=alert(1)>',
      description: 'Short.',
      image_url: 'https://media.dev.to/c.png',
      site_name: 'DEV Community',
    })
    expect(payload.text).not.toContain('\n')
  })

  it('offers a plain link after 422 and inserts it', async () => {
    fetchPreview.mockRejectedValue(new ApiError('No preview is available for this link', 422))
    await mount()
    await type('https://example.com/x')
    await preview_()

    expect(latest.phase).toBe('error')
    expect(latest.error?.message).toBe('No preview is available for this link.')
    expect(latest.canInsertPlainLink).toBe(true)

    await act(async () => latest.insertPlainLink())

    expect(insert).toHaveBeenCalledWith({ type: 'link', url: 'https://example.com/x' })
  })

  it('refuses a card whose response url is not http(s)', async () => {
    fetchPreview.mockResolvedValue({ ...preview, url: 'javascript:alert(1)' })
    await mount()
    await type('https://dev.to/short')
    await preview_()

    expect(latest.phase).toBe('error')
    expect(latest.card).toBeNull()
    expect(latest.canInsertPlainLink).toBe(true)
  })

  it('shows an invalid address under the field without a request', async () => {
    await mount()
    await type('javascript:alert(1)')
    await preview_()

    expect(fetchPreview).not.toHaveBeenCalled()
    expect(latest.fieldError).toBe('Enter a full address starting with https://.')
  })

  it('shows the server reason for a 400 under the field', async () => {
    fetchPreview.mockRejectedValue(new ApiError('That address is not allowed', 400))
    await mount()
    await type('https://example.com/x')
    await preview_()

    expect(latest.fieldError).toBe('That address is not allowed')
  })

  it('aborts on close', async () => {
    let signal: AbortSignal | undefined
    fetchPreview.mockImplementation((_url, options) => {
      signal = options?.signal
      return new Promise<LinkPreviewData>(() => undefined)
    })
    await mount()
    await type('https://example.com/x')
    await act(async () => {
      void latest.requestPreview()
    })

    expect(latest.phase).toBe('loading')
    expect(signal?.aborted).toBe(false)

    await mount(false)

    expect(signal?.aborted).toBe(true)
    expect(latest.phase).toBe('idle')
    expect(latest.value).toBe('')
  })

  it('aborts the previous request when a new address is typed', async () => {
    let signal: AbortSignal | undefined
    fetchPreview.mockImplementation((_url, options) => {
      signal = options?.signal
      return new Promise<LinkPreviewData>(() => undefined)
    })
    await mount()
    await type('https://example.com/x')
    await act(async () => {
      void latest.requestPreview()
    })
    await type('https://example.com/y')

    expect(signal?.aborted).toBe(true)
    expect(latest.phase).toBe('idle')
  })

  it('waits Retry-After on 429 and keeps the plain link', async () => {
    fetchPreview.mockRejectedValue(new ApiError('slow', 429, 3000))
    await mount()
    await type('https://example.com/x')
    await preview_()

    expect(latest.error?.kind).toBe('rate-limited')
    expect(latest.error?.message).toBe('Try again in 3 seconds.')
    expect(latest.waiting).toBe(true)
    expect(latest.canInsertPlainLink).toBe(true)

    await act(async () => vi.advanceTimersByTimeAsync(2999))
    expect(latest.waiting).toBe(true)

    await act(async () => vi.advanceTimersByTimeAsync(2))
    expect(latest.waiting).toBe(false)
  })

  it('refuses a new request while a wait is active, from every entry point', async () => {
    fetchPreview.mockRejectedValue(new ApiError('slow', 429, 3000))
    await mount()
    await type('https://example.com/x')
    await preview_()
    expect(fetchPreview).toHaveBeenCalledTimes(1)

    // Enter in the field, the button and "Try again" all call requestPreview.
    await preview_()
    await preview_()

    expect(fetchPreview).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTimeAsync(3001))
    await preview_()

    expect(fetchPreview).toHaveBeenCalledTimes(2)
  })

  it('restarts the wait cleanly after two consecutive 429s', async () => {
    fetchPreview
      .mockRejectedValueOnce(new ApiError('slow', 429, 1000))
      .mockRejectedValueOnce(new ApiError('slow', 429, 5000))
    await mount()
    await type('https://example.com/x')
    await preview_()
    await act(async () => vi.advanceTimersByTimeAsync(1001))
    await preview_()

    expect(fetchPreview).toHaveBeenCalledTimes(2)
    expect(latest.waiting).toBe(true)

    // The first timer must not end the second wait early.
    await act(async () => vi.advanceTimersByTimeAsync(4000))
    expect(latest.waiting).toBe(true)
    await act(async () => vi.advanceTimersByTimeAsync(1001))
    expect(latest.waiting).toBe(false)
  })

  it('clears the wait timer on close and on unmount', async () => {
    fetchPreview.mockRejectedValue(new ApiError('slow', 429, 3000))
    await mount()
    await type('https://example.com/x')
    await preview_()
    expect(vi.getTimerCount()).toBe(1)

    await mount(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(latest.waiting).toBe(false)

    await mount(true)
    await type('https://example.com/x')
    await preview_()
    expect(vi.getTimerCount()).toBe(1)

    act(() => root.unmount())
    expect(vi.getTimerCount()).toBe(0)
    root = createRoot(container)
  })
})

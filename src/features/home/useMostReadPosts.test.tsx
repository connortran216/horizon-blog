// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BlogPostSummary } from '../../core'
import { useMostReadPosts } from './useMostReadPosts'

const getMostReadPosts = vi.fn()

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => ({ getMostReadPosts }) }
})

const post = { id: '1', title: 'Most read blog' } as unknown as BlogPostSummary

const Probe = () => {
  const posts = useMostReadPosts()
  return <p>{posts.map((item) => item.title).join(',')}</p>
}

describe('useMostReadPosts whole-request budget', () => {
  let container: HTMLDivElement
  let root: Root
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    getMostReadPosts.mockReset()
    error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const answerAt = (ms: number) =>
    getMostReadPosts.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve([post]), ms)),
    )

  const mount = async () => {
    await act(async () => root.render(<Probe />))
  }

  const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))

  it('never renders an answer that settles at 6s, even long after', async () => {
    answerAt(6000) // headers at 1s, body done at 6s: the service only settles at 6s

    await mount()
    await advance(5999)
    expect(container.textContent).toBe('')
    await advance(1)
    expect(container.textContent).toBe('')
    await advance(500)
    expect(container.textContent).toBe('')
  })

  it('renders an answer that settles at 2.9s', async () => {
    answerAt(2900)

    await mount()
    await advance(2900)

    expect(container.textContent).toBe('Most read blog')
  })

  it('makes no state update and logs no error when unmounted before the answer', async () => {
    answerAt(2000)

    await mount()
    act(() => root.unmount())
    await advance(2500)

    expect(container.textContent).toBe('')
    expect(error).not.toHaveBeenCalled()
    root = createRoot(container)
  })

  it('aborts the request signal on unmount', async () => {
    let signal: AbortSignal | undefined
    getMostReadPosts.mockImplementation((_limit?: number, options?: { signal?: AbortSignal }) => {
      signal = options?.signal
      return new Promise(() => undefined)
    })

    await mount()
    expect(signal?.aborted).toBe(false)
    act(() => root.unmount())

    expect(signal?.aborted).toBe(true)
    root = createRoot(container)
  })
})

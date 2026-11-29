// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core'
import { usePublicTopics, usePublicTopicsState } from './usePublicTopics'

const getPublicTopics = vi.fn()

vi.mock('../../core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core')>()
  return { ...actual, getBlogService: () => ({ getPublicTopics }) }
})

const topic = (slug: string, name: string, postCount: number) => ({
  id: 1,
  slug,
  name,
  description: '',
  postCount,
})

const Probe = () => {
  const topics = usePublicTopics()
  return <p>{topics.map((item) => `${item.name}:${item.count}:${item.href}`).join(',')}</p>
}

const StateProbe = () => {
  const { topics, settled } = usePublicTopicsState()
  return <p>{`${settled ? 'settled' : 'pending'}:${topics.length}`}</p>
}

describe('usePublicTopics', () => {
  let container: HTMLDivElement
  let root: Root
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    getPublicTopics.mockReset()
    error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  const mount = async () => {
    await act(async () => root.render(<Probe />))
  }

  it('returns topics with posts', async () => {
    getPublicTopics.mockResolvedValue([
      topic('engineering', 'Engineering', 12),
      topic('ai', 'AI', 0),
      topic('design', 'Design', 3),
    ])

    await mount()

    expect(getPublicTopics).toHaveBeenCalledTimes(1)
    expect(container.textContent).toBe('Engineering:12:/topics/engineering,Design:3:/topics/design')
  })

  it('returns [] while loading', async () => {
    getPublicTopics.mockReturnValue(new Promise(() => undefined))

    await mount()

    expect(container.textContent).toBe('')
  })

  it('returns [] on failure and logs once', async () => {
    getPublicTopics.mockRejectedValue(new ApiError('slow down', 429))

    await mount()

    expect(container.textContent).toBe('')
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('ignores a response after unmount', async () => {
    let resolve: (value: unknown) => void = () => undefined
    getPublicTopics.mockReturnValue(new Promise((done) => (resolve = done)))

    await mount()
    act(() => root.unmount())
    await act(async () => resolve([topic('engineering', 'Engineering', 1)]))

    expect(error).not.toHaveBeenCalled()
    // A fresh root so afterEach can unmount it.
    root = createRoot(container)
    expect(container.textContent).toBe('')
  })

  it('reports whether the list has settled, by success or by failure', async () => {
    getPublicTopics.mockReturnValue(new Promise(() => undefined))
    await act(async () => root.render(<StateProbe />))
    expect(container.textContent).toBe('pending:0')

    getPublicTopics.mockResolvedValue([topic('engineering', 'Engineering', 1)])
    await act(async () => root.render(<StateProbe key="ok" />))
    expect(container.textContent).toBe('settled:1')

    getPublicTopics.mockRejectedValue(new ApiError('slow down', 429))
    await act(async () => root.render(<StateProbe key="failed" />))
    expect(container.textContent).toBe('settled:0')
  })
})

// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../core/services/api.service'
import type { AdminTopic } from './topics-admin.types'
import { useTopicAdmin } from './useTopicAdmin'

const service = vi.hoisted(() => ({
  listTopics: vi.fn(),
  createTopic: vi.fn(),
  updateTopic: vi.fn(),
}))

vi.mock('./topics-admin.service', () => ({ getTopicsAdminService: () => service }))

const make = (id: number, name: string, extra: Partial<AdminTopic> = {}): AdminTopic => ({
  id,
  slug: name.toLowerCase(),
  name,
  description: `${name} description`,
  hidden: false,
  post_count: 0,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  ...extra,
})

type Hook = ReturnType<typeof useTopicAdmin>
let current: Hook

const Probe = () => {
  current = useTopicAdmin()
  return null
}

describe('useTopicAdmin', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    Object.values(service).forEach((fn) => fn.mockReset())
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const mount = async () => {
    await act(async () => root.render(<Probe />))
  }

  it('replaces a row only from the server response', async () => {
    service.listTopics.mockResolvedValue({ data: [make(1, 'AI'), make(2, 'Design')] })
    let release: (value: unknown) => void = () => undefined
    service.updateTopic.mockReturnValue(new Promise((resolve) => (release = resolve)))
    await mount()

    let pending: Promise<boolean> = Promise.resolve(false)
    await act(async () => {
      pending = current.setHidden(2, true)
    })
    // In flight: the row is not shown as hidden yet.
    expect(current.topics.find((t) => t.id === 2)?.hidden).toBe(false)
    expect(current.pending).toEqual({ 'toggle:2': true })

    await act(async () => {
      release({ data: make(2, 'Design', { hidden: true }), message: 'Topic updated' })
      await pending
    })
    expect(current.topics.find((t) => t.id === 2)?.hidden).toBe(true)
    expect(current.notice).toBe('Design is hidden.')
    expect(service.updateTopic).toHaveBeenCalledWith(2, { hidden: true })
  })

  it('keeps the list unchanged when a save fails', async () => {
    const list = [make(1, 'AI'), make(2, 'Design')]
    service.listTopics.mockResolvedValue({ data: list })
    service.updateTopic.mockRejectedValue(new ApiError('Topic already exists', 409))
    await mount()

    let ok = true
    await act(async () => {
      ok = await current.updateTopic(1, { name: 'Design' })
    })
    expect(ok).toBe(false)
    expect(current.topics).toEqual(list)
    expect(current.errors['edit:1']).toEqual({
      field: 'name',
      message:
        'A topic with this name or address already exists. Names are compared ignoring case.',
    })
    expect(current.pending).toEqual({})
  })

  it('leaves a hidden or visible row as it was when hide or show fails, and reports why', async () => {
    const list = [make(1, 'AI', { hidden: true }), make(2, 'Design')]
    service.listTopics.mockResolvedValue({ data: list })
    await mount()

    service.updateTopic.mockRejectedValueOnce(new ApiError('Forbidden', 403))
    let ok = true
    await act(async () => {
      ok = await current.setHidden(2, true)
    })
    expect(ok).toBe(false)
    expect(current.topics).toEqual(list)
    expect(current.errors['toggle:2']).toMatchObject({
      field: 'form',
      message: 'Your account can no longer manage topics.',
    })

    service.updateTopic.mockRejectedValueOnce(new ApiError('Topic not found', 404))
    await act(async () => {
      await current.setHidden(1, false)
    })
    expect(current.topics).toEqual(list)
    expect(current.errors['toggle:1']?.message).toBe('This topic no longer exists.')
    expect(current.notice).toBeNull()
  })

  it('re-sorts the list after a rename', async () => {
    service.listTopics.mockResolvedValue({ data: [make(1, 'AI'), make(2, 'Design')] })
    service.updateTopic.mockResolvedValue({ data: make(1, 'Zed'), message: 'ok' })
    await mount()
    await act(async () => {
      await current.updateTopic(1, { name: 'Zed' })
    })
    expect(current.topics.map((t) => t.name)).toEqual(['Design', 'Zed'])
  })

  it('inserts a created topic in name order', async () => {
    service.listTopics.mockResolvedValue({
      data: [make(1, 'AI'), make(2, 'design'), make(3, 'Product')],
    })
    service.createTopic.mockResolvedValue({ data: make(9, 'Data'), message: 'Topic created' })
    await mount()

    await act(async () => {
      await current.createTopic({ name: 'Data', description: 'x', slug: '' })
    })
    expect(current.topics.map((t) => t.name)).toEqual(['AI', 'Data', 'design', 'Product'])
    expect(current.notice).toBe('Topic added.')
    expect(service.listTopics).toHaveBeenCalledTimes(1)
  })

  it('flags listDenied on a 403', async () => {
    service.listTopics.mockRejectedValue(new ApiError('Forbidden', 403))
    await mount()
    expect(current.listDenied).toBe(true)
    expect(current.listError).not.toBeNull()
    expect(current.loading).toBe(false)
  })

  it.each([401, 500])(
    'reports a %s list failure as an error with retry, not a denial',
    async (status) => {
      service.listTopics.mockRejectedValueOnce(new ApiError(`HTTP ${status}`, status))
      service.listTopics.mockResolvedValueOnce({ data: [make(1, 'AI')] })
      await mount()
      expect(current.listDenied).toBe(false)
      expect(current.listError).not.toBeNull()

      await act(async () => current.reload())
      expect(current.listError).toBeNull()
      expect(current.topics).toHaveLength(1)
    },
  )
})

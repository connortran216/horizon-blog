// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiService } from '../../core/services/api.service'
import { useTopicArchive } from './useTopicArchive'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

let container: HTMLDivElement
let root: Root

const Harness = () => {
  const { unknown, error } = useTopicArchive(10)
  return <output>{unknown ? 'not-found' : (error ?? 'ok')}</output>
}

const open = async () => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/topics/engineering']}>
        <Routes>
          <Route path="/topics/:topic" element={<Harness />} />
        </Routes>
      </MemoryRouter>,
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

// The real service and repository, with only the transport failing.
const failDetail = (status: number) =>
  vi.spyOn(apiService, 'get').mockImplementation(async (path: string) => {
    if (path === '/topics/engineering') throw new ApiError('failed', status)
    return { data: [], total: 0, page: 1, limit: 10 }
  })

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('logging a failed topic detail', () => {
  it('logs nothing for an ordinary 404', async () => {
    failDetail(404)
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await open()

    expect(container.textContent).toBe('not-found')
    expect(log).not.toHaveBeenCalled()
  })

  it('logs a 429 once, not once in the repository and again in the hook', async () => {
    failDetail(429)
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await open()

    expect(container.textContent).toBe('This topic could not load right now.')
    expect(log).toHaveBeenCalledTimes(1)
  })
})

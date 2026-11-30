// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useFeedTab } from './useFeedTab'

const auth = vi.hoisted(() => ({ status: 'authenticated' }))

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ status: auth.status }) }))

type Tab = ReturnType<typeof useFeedTab>
let latest: Tab
let location: ReturnType<typeof useLocation>
let navigationType: ReturnType<typeof useNavigationType>
let blogFilters = false

const Probe = () => {
  latest = useFeedTab({ blogFilters })
  location = useLocation()
  navigationType = useNavigationType()
  return null
}

describe('useFeedTab', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    auth.status = 'authenticated'
    blogFilters = false
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const mount = (path: string) =>
    act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/', path]} initialIndex={1}>
          <Probe />
        </MemoryRouter>,
      ),
    )

  it('reads the tab and offers tabs to a signed-in reader', async () => {
    await mount('/blog?feed=following')

    expect(latest.feed).toBe('following')
    expect(latest.showTabs).toBe(true)
    expect(latest.personalReady).toBe(true)
    expect(latest.latestReady).toBe(false)
  })

  it('shows Latest and no tabs while the session loads', async () => {
    auth.status = 'loading'
    await mount('/blog')

    expect(latest.feed).toBe('latest')
    expect(latest.showTabs).toBe(false)
    expect(latest.latestReady).toBe(true)
    expect(latest.personalReady).toBe(false)
  })

  it('holds back every list while a personal tab waits for the session', async () => {
    auth.status = 'loading'
    await mount('/blog?feed=for-you')

    expect(latest.feed).toBe('for-you')
    expect(latest.personalReady).toBe(false)
    expect(latest.latestReady).toBe(false)
    expect(location.search).toBe('?feed=for-you')
  })

  it("strips a guest's feed with replace", async () => {
    auth.status = 'unauthenticated'
    await mount('/?feed=for-you&x=1')

    expect(location.search).toBe('?x=1')
    expect(latest.feed).toBe('latest')
    expect(latest.showTabs).toBe(false)
    expect(latest.latestReady).toBe(true)
    // Replace: Back leaves the page, it does not return to the dirty URL.
    expect(navigationType).toBe('REPLACE')
  })

  it('strips an invalid feed and asks for nothing until it is gone', async () => {
    await mount('/?feed=garbage')

    expect(location.search).toBe('')
    expect(navigationType).toBe('REPLACE')
    expect(latest.feed).toBe('latest')
    expect(latest.latestReady).toBe(true)
  })

  it('strips blog filters on a personal tab when asked to', async () => {
    blogFilters = true
    await mount('/blog?feed=following&topic=ai&q=go&page=3')

    expect(location.search).toBe('?feed=following')
  })

  it("keeps a guest's /blog filters and removes only the feed", async () => {
    auth.status = 'unauthenticated'
    blogFilters = true
    await mount('/blog?feed=for-you&topic=ai&page=2')

    expect(location.search).toBe('?topic=ai&page=2')
    expect(latest.latestReady).toBe(true)
  })

  it('leaves Home filters alone', async () => {
    await mount('/?feed=following&topic=ai')

    expect(location.search).toBe('?feed=following&topic=ai')
  })

  it('switching tab pushes the new feed without page', async () => {
    await mount('/blog?feed=for-you&page=2')
    expect(location.search).toBe('?feed=for-you&page=2')

    await act(async () => latest.select('following'))

    expect(location.search).toBe('?feed=following')
    expect(navigationType).toBe('PUSH')
  })

  it('selecting Latest removes the feed param', async () => {
    await mount('/blog?feed=for-you')
    await act(async () => latest.select('latest'))

    expect(location.search).toBe('')
  })

  it('moves between tabs with replace when asked', async () => {
    await mount('/blog?feed=for-you')
    await act(async () => latest.select('following', 'replace'))

    expect(location.search).toBe('?feed=following')
    expect(navigationType).toBe('REPLACE')
  })

  it('keeps a personal tab and remembers where it was when the session ends (401)', async () => {
    await mount('/blog?feed=for-you&page=2')
    expect(latest.sessionEnded).toBeNull()

    await act(async () => latest.endSession())

    expect(latest.sessionEnded).toEqual({ from: '/blog?feed=for-you&page=2' })
    expect(latest.feed).toBe('for-you')
  })

  it('does not strip feed when the auth context goes to guest right after a session ended', async () => {
    await mount('/blog?feed=for-you')
    await act(async () => latest.endSession())

    auth.status = 'unauthenticated'
    await mount('/blog?feed=for-you')

    expect(location.search).toBe('?feed=for-you')
    expect(latest.feed).toBe('for-you')
    expect(latest.sessionEnded).toEqual({ from: '/blog?feed=for-you' })
    expect(latest.showTabs).toBe(false)
    expect(latest.personalReady).toBe(false)
  })

  it('latches on its own when the session goes from signed in to guest on a personal tab', async () => {
    await mount('/blog?feed=for-you')

    auth.status = 'unauthenticated'
    await mount('/blog?feed=for-you')

    expect(location.search).toBe('?feed=for-you')
    expect(latest.sessionEnded).toEqual({ from: '/blog?feed=for-you' })
  })

  it('ends the latch on navigation and when the reader signs in again', async () => {
    await mount('/blog?feed=for-you')
    await act(async () => latest.endSession())
    expect(latest.sessionEnded).not.toBeNull()

    await act(async () => latest.select('following'))
    expect(latest.sessionEnded).toBeNull()

    await mount('/blog?feed=for-you')
    await act(async () => latest.endSession())
    auth.status = 'unauthenticated'
    await mount('/blog?feed=for-you')
    auth.status = 'authenticated'
    await mount('/blog?feed=for-you')

    expect(latest.sessionEnded).toBeNull()
  })

  it('names the viewer', async () => {
    await mount('/blog')
    expect(latest.viewerId).toBeNull()
  })

  it('clears only the page', async () => {
    await mount('/blog?feed=for-you&page=2')
    await act(async () => latest.clearPage())

    expect(location.search).toBe('?feed=for-you')
  })
})

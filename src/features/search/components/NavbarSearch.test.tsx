// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Link, MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import NavbarSearch from './NavbarSearch'

const search = vi.fn()

vi.mock('../search.service', () => ({ getSearchService: () => ({ search }) }))

describe('NavbarSearch', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    search.mockReset()
    search.mockResolvedValue({
      posts: [],
      postTotal: 0,
      authors: [],
      topics: [{ slug: 'ai', name: 'AI', postCount: 1, href: '/topics/ai' }],
    })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() =>
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter initialEntries={['/blog']}>
            <NavbarSearch />
            <Link to="/about">About</Link>
            <button type="button">Elsewhere</button>
          </MemoryRouter>
        </ChakraProvider>,
      ),
    )
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  const trigger = () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="Search Horizon"]')!
  const field = () => container.querySelector<HTMLInputElement>('input[type="search"]')
  const flush = (ms = 50) => act(async () => vi.advanceTimersByTimeAsync(ms))
  const open = async () => {
    act(() => trigger().click())
    await flush()
  }
  const keydown = (target: Element, key: string) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    })
  const typeInto = async (value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(field(), value)
      field()!.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  it('names the trigger and wires aria-expanded', async () => {
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(trigger().textContent).toBe('')

    await open()

    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    const panel = container.querySelector(
      `#${CSS.escape(trigger().getAttribute('aria-controls')!)}`,
    )
    expect(panel?.getAttribute('role')).toBe('dialog')
    expect(panel?.getAttribute('aria-label')).toBe('Search Horizon')
    expect(panel?.contains(field())).toBe(true)
  })

  it('renders nothing of the panel until it is opened', async () => {
    expect(field()).toBeNull()

    await open()

    expect(field()).not.toBeNull()
  })

  it('moves focus to the field on open', async () => {
    await open()

    expect(document.activeElement).toBe(field())
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    await open()
    await keydown(field()!, 'Escape')
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(field()).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it('closes on an outside click', async () => {
    await open()
    const outside = container.querySelector<HTMLButtonElement>('button:not([aria-label])')!
    act(() => {
      outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      outside.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      outside.click()
    })
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('closes when the route changes', async () => {
    await open()
    act(() => container.querySelector<HTMLAnchorElement>('a[href="/about"]')!.click())
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('closes on Enter even when only the query string changes', async () => {
    await open()
    await typeInto('go')
    await keydown(field()!, 'Enter')
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(field()).toBeNull()
  })

  it('closes when a result is chosen', async () => {
    await open()
    await typeInto('ai')
    await flush(450)
    act(() => container.querySelector<HTMLAnchorElement>('a[href="/topics/ai"]')!.click())
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('starts empty each time it is opened and aborts a request that is still running', async () => {
    let signal: AbortSignal | undefined
    search.mockImplementation((_q: string, options: { signal: AbortSignal }) => {
      signal = options.signal
      return new Promise(() => undefined)
    })
    await open()
    await typeInto('go')
    await flush(450)
    expect(signal?.aborted).toBe(false)

    await keydown(field()!, 'Escape')
    await flush()
    expect(signal?.aborted).toBe(true)

    await open()
    expect(field()!.value).toBe('')
  })
})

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

  const triggers = () =>
    Array.from(container.querySelectorAll<HTMLButtonElement>('button[aria-label="Search Horizon"]'))
  const trigger = () => triggers()[0]
  // The palette is a modal, so it is portalled out of the container.
  const field = () => document.querySelector<HTMLInputElement>('input[type="search"]')
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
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
    expect(triggers()).toHaveLength(1)
    for (const button of triggers()) {
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    }

    await open()

    for (const button of triggers()) expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(dialog()?.getAttribute('aria-modal')).toBe('true')
    expect(dialog()?.getAttribute('aria-label')).toBe('Search Horizon')
    expect(dialog()?.contains(field())).toBe(true)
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

  it('closes on a click outside the palette', async () => {
    await open()
    const outside = document.querySelector<HTMLElement>('.chakra-modal__content-container')!
    act(() => {
      outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      outside.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      outside.click()
    })
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('opens from / and from Ctrl+K anywhere that is not a text field', async () => {
    await keydown(document.body, '/')
    await flush()
    expect(field()).not.toBeNull()

    await keydown(field()!, 'Escape')
    await flush(400)
    expect(field()).toBeNull()

    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }),
      )
    })
    await flush()
    expect(field()).not.toBeNull()
  })

  it('leaves a slash typed into a text field alone', async () => {
    const input = document.createElement('input')
    container.appendChild(input)
    await keydown(input, '/')
    await flush()

    expect(field()).toBeNull()
  })

  it('closes when the route changes', async () => {
    await open()
    act(() => container.querySelector<HTMLAnchorElement>('a[href="/about"]')!.click())
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('stays open on Enter while nothing has settled', async () => {
    await open()
    await typeInto('go')
    await keydown(field()!, 'Enter')
    await flush(0)

    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(field()).not.toBeNull()
  })

  it('opens the first result on Enter and closes', async () => {
    await open()
    await typeInto('ai')
    await flush(450)
    await keydown(field()!, 'Enter')
    await flush()

    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(field()).toBeNull()
  })

  it('closes when a result is chosen', async () => {
    await open()
    await typeInto('ai')
    await flush(450)
    act(() => document.querySelector<HTMLAnchorElement>('a[href="/topics/ai"]')!.click())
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

// @vitest-environment jsdom

/**
 * Hardening against a rejected `decode()`.
 *
 * `decode()` can reject while the element is still waiting on, or about to
 * receive, its image. The element's own `load` and `error` events decide
 * whether the image failed; a rejected decode alone must not move the frame
 * into its terminal error state, where the `<img>` is unmounted and a later
 * `load` can never reach it.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import { ResponsiveImage } from './ResponsiveImage'

const flush = () => act(async () => {})

const setImageState = (complete: boolean, naturalWidth: number) => {
  Object.defineProperty(HTMLImageElement.prototype, 'complete', {
    configurable: true,
    get: () => complete,
  })
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
    configurable: true,
    get: () => naturalWidth,
  })
}

const proto = HTMLImageElement.prototype as { decode?: () => Promise<void> }
const STUBBED = ['complete', 'naturalWidth', 'decode'] as const

describe('ResponsiveImage decode handling', () => {
  const originals = new Map<string, PropertyDescriptor | undefined>()
  let container: HTMLDivElement
  let root: Root

  const mount = async () => {
    await act(async () => {
      root.render(
        <ChakraProvider theme={theme}>
          <ResponsiveImage src="/a.jpg" alt="Cover" aspectRatio="16 / 9" loading="lazy" />
        </ChakraProvider>,
      )
    })
    await flush()
  }

  const loadingPlaceholder = () => container.querySelector('[aria-busy="true"]')
  const hasError = () =>
    Array.from(container.querySelectorAll('button')).some((b) => b.textContent === 'Try again')

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    STUBBED.forEach((key) =>
      originals.set(key, Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, key)),
    )
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    // Put back exactly what was on the prototype before each test: restore the
    // saved descriptor, and delete only a property that did not exist before.
    STUBBED.forEach((key) => {
      const original = originals.get(key)

      if (original) {
        Object.defineProperty(HTMLImageElement.prototype, key, original)
      } else {
        delete (HTMLImageElement.prototype as unknown as Record<string, unknown>)[key]
      }
    })
    originals.clear()
  })

  it('keeps waiting when decode rejects before a lazy image loads, then shows it', async () => {
    setImageState(false, 0)
    proto.decode = () => Promise.reject(new DOMException('', 'EncodingError'))

    await mount()

    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    expect(hasError()).toBe(false)
    expect(loadingPlaceholder()).not.toBeNull()

    setImageState(true, 1200)
    await act(async () => {
      img!.dispatchEvent(new Event('load'))
    })

    expect(container.querySelector('img')).toBe(img)
    expect(hasError()).toBe(false)
    expect(loadingPlaceholder()).toBeNull()
  })

  it('reaches ready for a cached image with no load event', async () => {
    setImageState(true, 1200)
    proto.decode = () => Promise.resolve()

    await mount()

    expect(container.querySelector('img')).not.toBeNull()
    expect(hasError()).toBe(false)
    expect(loadingPlaceholder()).toBeNull()
  })

  it('reaches ready when decode rejects but the image is already complete with a size', async () => {
    setImageState(true, 1200)
    proto.decode = () => Promise.reject(new DOMException('', 'EncodingError'))

    await mount()

    expect(container.querySelector('img')).not.toBeNull()
    expect(hasError()).toBe(false)
    expect(loadingPlaceholder()).toBeNull()
  })

  it('still shows the error message and retry after a real load error', async () => {
    setImageState(false, 0)
    proto.decode = () => new Promise<void>(() => {})

    await mount()

    await act(async () => {
      container.querySelector('img')!.dispatchEvent(new Event('error'))
    })

    expect(hasError()).toBe(true)
    expect(container.textContent).toContain('load the image')
  })
})

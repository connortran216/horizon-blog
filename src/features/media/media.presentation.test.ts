// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { applyResponsiveMediaAttributes, getResponsiveImageAttributes } from './media.presentation'

describe('responsive media presentation', () => {
  const source = {
    id: '1',
    url: 'https://media.test/original.png',
    width: 1200,
    height: 800,
    variants: [
      {
        url: 'https://media.test/w640.webp',
        mimeType: 'image/webp',
        sizeBytes: 6400,
        width: 640,
        height: 427,
      },
      {
        url: 'https://media.test/w320.webp',
        mimeType: 'image/webp',
        sizeBytes: 3200,
        width: 320,
        height: 213,
      },
    ],
  }

  it('builds an ordered width srcset and lazy defaults', () => {
    expect(getResponsiveImageAttributes(source, '100vw')).toEqual({
      src: source.url,
      srcSet: 'https://media.test/w320.webp 320w, https://media.test/w640.webp 640w',
      sizes: '100vw',
      width: 1200,
      height: 800,
      loading: 'lazy',
      decoding: 'async',
      fetchPriority: undefined,
    })
  })

  it('keeps a variant-less GIF on its original URL with no srcset or sizes', () => {
    const gif = { ...source, url: 'https://media.test/loop.gif', variants: [] }

    expect(getResponsiveImageAttributes(gif, '100vw')).toMatchObject({
      src: 'https://media.test/loop.gif',
      srcSet: undefined,
      sizes: undefined,
    })
  })

  it('keeps the original URL as an eager hero fallback', () => {
    expect(getResponsiveImageAttributes({ ...source, variants: [] }, '100vw', true)).toEqual({
      src: source.url,
      srcSet: undefined,
      sizes: undefined,
      width: 1200,
      height: 800,
      loading: 'eager',
      decoding: 'async',
      fetchPriority: 'high',
    })
  })

  it('removes a stale srcset and sizes when the item has no variants', () => {
    const root = document.createElement('div')
    root.innerHTML = `<img src="${source.url}" srcset="old.webp 320w" sizes="100vw" />`

    applyResponsiveMediaAttributes(root, { '1': { ...source, variants: [] } })

    const img = root.querySelector('img')
    expect(img?.hasAttribute('srcset')).toBe(false)
    expect(img?.hasAttribute('sizes')).toBe(false)
  })
})

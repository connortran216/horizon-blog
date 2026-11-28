import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearReturnDestination,
  readReturnDestination,
  rememberReturnDestination,
} from './returnDestination'

const makeStorage = () => {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

beforeEach(() => {
  vi.stubGlobal('window', { localStorage: makeStorage() })
})
afterEach(() => vi.unstubAllGlobals())

describe('returnDestination', () => {
  it('stores only same-origin paths', () => {
    rememberReturnDestination('https://evil.example/x')
    expect(readReturnDestination()).toBeNull()
    rememberReturnDestination('//evil.example/x')
    expect(readReturnDestination()).toBeNull()

    rememberReturnDestination('/blog-editor')
    expect(readReturnDestination()).toBe('/blog-editor')

    clearReturnDestination()
    expect(readReturnDestination()).toBeNull()
  })

  it.each(['/.//evil.com', '/..//evil.com', '/%2e//evil.com', '/./\\evil.com'])(
    'does not store %s',
    (destination) => {
      rememberReturnDestination(destination)
      expect(readReturnDestination()).toBeNull()
    },
  )

  it('stores legitimate nested paths', () => {
    rememberReturnDestination('/a/b/c?x=1')
    expect(readReturnDestination()).toBe('/a/b/c?x=1')
  })

  it.each([undefined, null, '/'])('clears a remembered destination when called with %s', (value) => {
    rememberReturnDestination('/blog-editor')
    rememberReturnDestination(value)
    expect(readReturnDestination()).toBeNull()
  })

  it('returns null when storage throws', () => {
    const throwing = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('window', {
      localStorage: { getItem: throwing, setItem: throwing, removeItem: throwing },
    })

    expect(() => rememberReturnDestination('/blog-editor')).not.toThrow()
    expect(readReturnDestination()).toBeNull()
    expect(() => clearReturnDestination()).not.toThrow()
  })
})

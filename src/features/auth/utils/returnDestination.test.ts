import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearReturnDestination,
  readReturnDestination,
  resolveSignInState,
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

  it.each([undefined, null, '/'])(
    'clears a remembered destination when called with %s',
    (value) => {
      rememberReturnDestination('/blog-editor')
      rememberReturnDestination(value)
      expect(readReturnDestination()).toBeNull()
    },
  )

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

describe('resolveSignInState', () => {
  it('prefers the router-state destination', () => {
    expect(resolveSignInState('/blog-editor', '/profile')).toEqual({ from: '/blog-editor' })
  })

  it('falls back to the remembered destination when there is no router state', () => {
    expect(resolveSignInState(undefined, '/blog-editor')).toEqual({ from: '/blog-editor' })
    expect(resolveSignInState(null, '/blog-editor')).toEqual({ from: '/blog-editor' })
  })

  it('is undefined when nothing is remembered', () => {
    expect(resolveSignInState(undefined, null)).toBeUndefined()
    expect(resolveSignInState('/', null)).toBeUndefined()
  })

  it('ignores invalid destinations from either source', () => {
    expect(resolveSignInState('//evil.example', '/blog-editor')).toEqual({ from: '/blog-editor' })
    expect(resolveSignInState('/.//evil.example', '//evil.example')).toBeUndefined()
    expect(resolveSignInState(undefined, 'https://evil.example')).toBeUndefined()
  })
})

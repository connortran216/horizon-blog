import { describe, expect, it, vi } from 'vitest'
import { LANGUAGE_PRIORITY_STORAGE_KEY } from './language-priority'
import { readLanguagePriority, writeLanguagePriority } from './language-priority.storage'

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = { ...initial }
  return {
    getItem: vi.fn((key: string) => data[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data[key] = value
    }),
  } as unknown as Storage
}

describe('language priority storage', () => {
  it('reads a stored value', () => {
    expect(readLanguagePriority(memoryStorage({ [LANGUAGE_PRIORITY_STORAGE_KEY]: 'vi' }))).toBe(
      'vi',
    )
    expect(readLanguagePriority(memoryStorage())).toBe('both')
    expect(readLanguagePriority(memoryStorage({ [LANGUAGE_PRIORITY_STORAGE_KEY]: 'zz' }))).toBe(
      'both',
    )
  })

  it('returns both when getItem throws', () => {
    const storage = {
      getItem: () => {
        throw new Error('blocked')
      },
    } as unknown as Storage
    expect(readLanguagePriority(storage)).toBe('both')
  })

  it('keeps working when setItem throws', () => {
    const storage = {
      setItem: () => {
        throw new Error('quota')
      },
    } as unknown as Storage
    expect(() => writeLanguagePriority('en', storage)).not.toThrow()
  })

  it('writes the value under the key', () => {
    const storage = memoryStorage()
    writeLanguagePriority('en', storage)
    expect(storage.setItem).toHaveBeenCalledWith(LANGUAGE_PRIORITY_STORAGE_KEY, 'en')
  })
})

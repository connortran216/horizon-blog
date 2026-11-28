import { describe, expect, it } from 'vitest'
import { getAuthorArchivePath } from './blog.utils'

describe('getAuthorArchivePath', () => {
  it('builds the canonical author path', () => {
    expect(getAuthorArchivePath(1, 'Connor Tran')).toBe('/authors/connor-tran-aa1K2Lroie')
  })

  it('returns null without an id', () => {
    expect(getAuthorArchivePath(undefined, 'Connor Tran')).toBeNull()
    expect(getAuthorArchivePath(null, 'Connor Tran')).toBeNull()
  })
})

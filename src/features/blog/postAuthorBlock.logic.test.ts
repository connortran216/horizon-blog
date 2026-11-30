import { describe, expect, it } from 'vitest'

import { authorBlockVisible, otherPostsFor } from './postAuthorBlock.logic'

describe('post author block logic', () => {
  it('drops the current post and keeps two', () => {
    const posts = [{ id: '1' }, { id: '2' }, { id: '3' }]

    expect(otherPostsFor(posts, 1)).toEqual([{ id: '2' }, { id: '3' }])
    expect(otherPostsFor(posts, 4)).toEqual([{ id: '1' }, { id: '2' }])
    expect(otherPostsFor([{ id: '1' }], 1)).toEqual([])
  })

  it('hides the block for a missing or out-of-range id', () => {
    expect(authorBlockVisible({ authorId: 7 })).toBe(true)
    expect(authorBlockVisible({ authorId: undefined })).toBe(false)
    expect(authorBlockVisible({ authorId: 0 })).toBe(false)
    expect(authorBlockVisible({ authorId: 2_147_483_648 })).toBe(false)
  })
})

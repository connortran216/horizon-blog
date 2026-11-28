import { describe, expect, it } from 'vitest'
import { matchAuthorIdBySlug, slugifyAuthorName } from './author-slug.utils'
import { toPublicAuthorPath } from './public-author-code.mjs'
import { getAuthorArchivePath } from '../../features/blog/blog.utils'

describe('slugifyAuthorName', () => {
  it('produces the slug the published URLs already use', () => {
    expect(slugifyAuthorName('Connor Tran')).toBe('connor-tran')
  })

  it('strips diacritics like the gateway', () => {
    expect(slugifyAuthorName('Cảnh Trần Tuấn')).toBe('canh-tran-tuan')
  })

  it('is the same function the archive path is built from', () => {
    // If these two ever disagree, every author link in the app points at a name
    // part the gateway would redirect away from.
    const name = 'Cảnh  Trần_Tuấn (Editor)'

    expect(getAuthorArchivePath(7, name)).toBe(toPublicAuthorPath(7, name))
    expect(getAuthorArchivePath(7, name)).toContain(`/authors/${slugifyAuthorName(name)}-`)
  })

  it('falls back to the fixed word when a name slugifies to nothing', () => {
    expect(getAuthorArchivePath(7, '???')).toMatch(/^\/authors\/author-a[0-9A-Za-z]{9}$/)
  })
})

describe('matchAuthorIdBySlug', () => {
  const candidates = [
    { id: 1, name: 'Connor Tran' },
    { id: 2, name: 'Cảnh Trần Tuấn' },
  ]

  it('finds the author a shared link names', () => {
    expect(matchAuthorIdBySlug('connor-tran', candidates)).toBe('1')
  })

  it('answers nothing for a slug nobody published under', () => {
    // The archive turns this into a 404 rather than "the author identifier is
    // invalid" - the identifier is fine, there is just no such author.
    expect(matchAuthorIdBySlug('nobody', candidates)).toBe('')
    expect(matchAuthorIdBySlug('', candidates)).toBe('')
  })

  it('ignores candidates without a usable id or name', () => {
    expect(matchAuthorIdBySlug('ghost', [{ name: 'Ghost' }, { id: 0, name: 'Ghost' }])).toBe('')
    expect(matchAuthorIdBySlug('connor-tran', [{ id: 3 }, ...candidates])).toBe('1')
  })

  it('takes the first match, so paging further cannot change the answer', () => {
    expect(
      matchAuthorIdBySlug('connor-tran', [
        { id: 1, name: 'Connor Tran' },
        { id: 9, name: 'connor tran' },
      ]),
    ).toBe('1')
  })

  it('resolves an accented legacy slug in both spellings', () => {
    const accented = [{ id: 2, name: 'Cảnh Trần Tuấn' }]

    expect(matchAuthorIdBySlug('canh-tran-tuan', accented)).toBe('2')
    expect(matchAuthorIdBySlug('cnh-trn-tun', accented)).toBe('2')
  })
})

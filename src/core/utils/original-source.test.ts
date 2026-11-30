import { describe, expect, it } from 'vitest'
import { originalSourceFrom } from './original-source.mjs'

describe('originalSourceFrom', () => {
  it('returns the host without www', () => {
    expect(originalSourceFrom('https://www.example.com/a/b?x=1')).toEqual({
      href: 'https://www.example.com/a/b?x=1',
      host: 'example.com',
    })
    expect(originalSourceFrom('http://dev.to/someone/post')?.host).toBe('dev.to')
  })

  it('keeps punycode so a look-alike host stays visible', () => {
    const source = originalSourceFrom('https://ex\u0430mple.com/post')

    expect(source?.host).toMatch(/^xn--[a-z0-9-]+\.com$/)
    expect(source?.href).toBe(`https://${source?.host}/post`)
  })

  it('refuses javascript:, data:, relative, user-info and 2049-character values', () => {
    const tooLong = `https://example.com/${'a'.repeat(2049 - 'https://example.com/'.length)}`

    expect(tooLong).toHaveLength(2049)
    for (const value of [
      'javascript:alert(1)',
      'data:text/html,<script>1</script>',
      'ftp://example.com/a',
      '/relative/path',
      '//example.com/a',
      'example.com',
      'https://user@example.com/a',
      'https://user:secret@example.com/a',
      'https://exam ple.com/a',
      'https://example.com/\nx',
      ' https://example.com/a',
      tooLong,
    ]) {
      expect(originalSourceFrom(value), value).toBeNull()
    }
    expect(originalSourceFrom(tooLong.slice(0, 2048))).not.toBeNull()
  })

  it('refuses null and non-strings', () => {
    for (const value of [null, undefined, 0, {}, [], true, '']) {
      expect(originalSourceFrom(value)).toBeNull()
    }
  })
})

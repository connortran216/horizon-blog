import { describe, expect, it } from 'vitest'

import { ApiError, ApiTimeoutError } from '../../core/services/api.service'
import {
  FILE_EMPTY_TEXT,
  FILE_REFUSED_TEXT,
  FILE_TYPE_TEXT,
  GENERIC_FAILURE_TEXT,
  IMPORT_FILE_MAX_BYTES,
  TIMEOUT_TEXT,
  URL_INVALID_TEXT,
  URL_PORT_TEXT,
  URL_TOO_LONG_TEXT,
  URL_USER_INFO_TEXT,
  importFailure,
  ImportResponseError,
  importWaitMs,
  importWaitStage,
  isImportReport,
  rateLimitText,
  skipReasonText,
  toImportReport,
  validateImportUrl,
  validateMarkdownFile,
  validateOriginalUrl,
} from './import.logic'
import type { ApiImportImage, ApiImportResult } from './import.types'

const image = (patch: Partial<ApiImportImage> = {}): ApiImportImage => ({
  source_url: 'https://cdn.example.com/a.png',
  status: 'imported',
  reason: null,
  media_id: 1,
  ...patch,
})

const result = (images: ApiImportImage[]): ApiImportResult => ({
  post: { id: 41 } as ApiImportResult['post'],
  images,
})

describe('validateImportUrl', () => {
  it('refuses javascript:, ftp: and relative links', () => {
    for (const value of ['javascript:alert(1)', 'ftp://example.com/a', '/a/b', 'example.com', '']) {
      expect(validateImportUrl(value), value).toBe(URL_INVALID_TEXT)
    }
  })

  it('refuses a link with a user name or a password', () => {
    expect(validateImportUrl('https://me@example.com/a')).toBe(URL_USER_INFO_TEXT)
    expect(validateImportUrl('https://me:pw@example.com/a')).toBe(URL_USER_INFO_TEXT)
  })

  it('refuses port 8080 and accepts 443, 80 and none', () => {
    expect(validateImportUrl('https://example.com:8080/a')).toBe(URL_PORT_TEXT)
    expect(validateImportUrl('https://example.com:443/a')).toBeNull()
    expect(validateImportUrl('http://example.com:80/a')).toBeNull()
    expect(validateImportUrl('https://example.com/a')).toBeNull()
  })

  it('refuses 2049 characters and accepts 2048', () => {
    const base = 'https://example.com/'

    expect(validateImportUrl(base + 'a'.repeat(2049 - base.length))).toBe(URL_TOO_LONG_TEXT)
    expect(validateImportUrl(base + 'a'.repeat(2048 - base.length))).toBeNull()
  })

  it('measures the length in bytes, as the server does', () => {
    // 1120 characters, 2220 bytes.
    expect(validateImportUrl(`https://example.com/${'\u00e9'.repeat(1100)}`)).toBe(
      URL_TOO_LONG_TEXT,
    )
    expect(validateImportUrl(`https://example.com/${'a'.repeat(1100)}`)).toBeNull()
  })

  it('judges the trimmed value', () => {
    expect(validateImportUrl('  https://dev.to/a/b  ')).toBeNull()
  })
})

describe('validateOriginalUrl', () => {
  it('accepts an empty value and applies the link rules otherwise', () => {
    expect(validateOriginalUrl('   ')).toBeNull()
    expect(validateOriginalUrl('https://dev.to/a')).toBeNull()
    expect(validateOriginalUrl('javascript:1')).toBe(URL_INVALID_TEXT)
    expect(validateOriginalUrl('https://u@dev.to/a')).toBe(URL_USER_INFO_TEXT)
  })
})

describe('validateMarkdownFile', () => {
  it('refuses a .html file, an empty file and a 1.1 MB file', () => {
    expect(validateMarkdownFile({ name: 'post.html', size: 10 })).toBe(FILE_TYPE_TEXT)
    expect(validateMarkdownFile({ name: 'post.md', size: 0 })).toBe(FILE_EMPTY_TEXT)
    expect(validateMarkdownFile({ name: 'post.md', size: Math.round(1.1 * 1024 * 1024) })).toBe(
      'This file is 1.1 MB. Files can be up to 1 MB.',
    )
  })

  it('accepts .md, .markdown and .txt in any case, up to exactly 1 MiB', () => {
    for (const name of ['a.md', 'a.MARKDOWN', 'notes.Txt']) {
      expect(validateMarkdownFile({ name, size: 5 }), name).toBeNull()
    }
    expect(validateMarkdownFile({ name: 'a.md', size: IMPORT_FILE_MAX_BYTES })).toBeNull()
    expect(validateMarkdownFile({ name: 'a.md', size: IMPORT_FILE_MAX_BYTES + 1 })).toMatch(
      /^This file is 1\.1 MB/,
    )
  })
})

describe('toImportReport', () => {
  it('caps the skipped list at 20 but counts them all', () => {
    const skipped = Array.from({ length: 25 }, (_, index) =>
      image({
        source_url: `https://x.test/${index}.png`,
        status: 'skipped',
        reason: 'blocked',
        media_id: null,
      }),
    )
    const report = toImportReport(result([image(), ...skipped]), 'dev.to')

    expect(report.skipped).toHaveLength(20)
    expect(report.skipped[0].sourceUrl).toBe('https://x.test/0.png')
    expect(report.skippedCount).toBe(25)
    expect(report.importedCount).toBe(1)
    expect(report.postId).toBe(41)
    expect(report.sourceLabel).toBe('dev.to')
  })

  it('maps an unknown reason to the generic sentence', () => {
    const report = toImportReport(
      result([
        image({ status: 'skipped', reason: 'brand_new_reason', media_id: null }),
        image({ status: 'skipped', reason: null, media_id: null }),
        image({ status: 'skipped', reason: '__proto__', media_id: null }),
      ]),
      'a.md',
    )

    expect(report.skipped.map((item) => item.reason)).toEqual(['unknown', 'unknown', 'unknown'])
    expect(skipReasonText('unknown')).toBe("it couldn't be imported")
    expect(skipReasonText('too_large')).toBe('it is larger than 10 MB')
  })

  it('clamps a very long source address', () => {
    const report = toImportReport(
      result([image({ status: 'skipped', source_url: 'https://x.test/' + 'a'.repeat(5000) })]),
      'a.md',
    )

    expect(report.skipped[0].sourceUrl.length).toBeLessThan(400)
    expect(isImportReport(report)).toBe(true)
  })
})

describe('isImportReport', () => {
  const good = {
    postId: 4,
    sourceLabel: 'dev.to',
    skipped: [{ sourceUrl: 'https://x.test/a.png', reason: 'blocked' }],
    skippedCount: 1,
    importedCount: 2,
  }

  it('accepts a well-formed report and nothing else', () => {
    expect(isImportReport(good)).toBe(true)
    for (const bad of [
      null,
      'report',
      {},
      { ...good, postId: 0 },
      { ...good, postId: '4' },
      { ...good, sourceLabel: '' },
      { ...good, skipped: 'x' },
      { ...good, skipped: [{ sourceUrl: 5, reason: 'x' }] },
      { ...good, skipped: Array.from({ length: 21 }, () => good.skipped[0]), skippedCount: 21 },
      { ...good, skippedCount: 0 },
      { ...good, importedCount: -1 },
    ]) {
      expect(isImportReport(bad), JSON.stringify(bad)).toBe(false)
    }
  })
})

describe('importWaitStage', () => {
  it('moves through the three waiting stages at 5 s and 20 s', () => {
    expect(importWaitStage(0)).toBe('fetching')
    expect(importWaitStage(4999)).toBe('fetching')
    expect(importWaitStage(5000)).toBe('images')
    expect(importWaitStage(19_999)).toBe('images')
    expect(importWaitStage(20_000)).toBe('almost')
  })
})

describe('rateLimitText', () => {
  it('writes the wait in minutes, then 1 minute, then seconds, never 0', () => {
    expect(rateLimitText(360_000)).toBe('You can import again in 6 minutes.')
    expect(rateLimitText(61_000)).toBe('You can import again in 2 minutes.')
    expect(rateLimitText(60_000)).toBe('You can import again in 1 minute.')
    expect(rateLimitText(30_000)).toBe('You can import again in 30 seconds.')
    expect(rateLimitText(1)).toBe('You can import again in 1 second.')
  })
})

describe('importFailure', () => {
  it('shows the server sentence for 413, 415 and a link 400 under the field, by status', () => {
    for (const status of [400, 413, 415]) {
      expect(importFailure(new ApiError('Their sentence', status))).toEqual({
        kind: 'field',
        message: 'Their sentence',
      })
    }
    expect(importFailure(new ApiError('Could not import this address', 422))).toEqual({
      kind: 'rejected',
      message: 'Could not import this address',
    })
  })

  it('shows a file 400 for the form as a whole: three different refusals share it', () => {
    for (const message of [
      'file is required',
      'The file must be UTF-8 text',
      'original_url must be a public http or https address',
    ]) {
      expect(importFailure(new ApiError(message, 400), 'file')).toEqual({
        kind: 'rejected',
        message,
      })
    }
    expect(importFailure(new ApiError('HTTP 400', 400), 'file')).toEqual({
      kind: 'rejected',
      message: FILE_REFUSED_TEXT,
    })
    // 413 and 415 name the file and stay under its field.
    expect(importFailure(new ApiError('x', 413), 'file').kind).toBe('field')
    expect(importFailure(new ApiError('x', 415), 'file').kind).toBe('field')
  })

  it('falls back to its own sentence when the answer was not a message', () => {
    expect(importFailure(new ApiError('HTTP 413', 413)).message).toMatch(/up to 1 MB/)
    expect(importFailure(new ApiError('', 422)).message).toBe("We couldn't import this address.")
  })

  it('waits for Retry-After on 429 and 503, bounded', () => {
    expect(importFailure(new ApiError('x', 429, 300_000))).toMatchObject({
      kind: 'rate-limited',
      waitMs: 300_000,
      message: 'You can import again in 5 minutes.',
    })
    expect(importFailure(new ApiError('x', 503, 5000))).toMatchObject({
      kind: 'busy',
      waitMs: 5000,
    })
    expect(importWaitMs(new ApiError('x', 429, 0))).toBe(1000)
    expect(importWaitMs(new ApiError('x', 429, 99_999_999))).toBe(15 * 60 * 1000)
    expect(importWaitMs(new ApiError('x', 429))).toBe(60_000)
    expect(importWaitMs(new ApiError('x', 503))).toBe(5000)
  })

  it('says to check the drafts when the answer cannot be trusted, never to retry', () => {
    for (const error of [
      new ApiError('Bad gateway', 502),
      new ApiError('Gateway timeout', 504),
      new ApiError('x', 0),
      new ApiTimeoutError(35_000),
      new TypeError('Failed to fetch'),
      new ImportResponseError(),
    ]) {
      const failure = importFailure(error)

      expect(failure.message, String(error)).toBe(TIMEOUT_TEXT)
      expect(failure.waitMs).toBeUndefined()
    }
    expect(importFailure(new ImportResponseError()).kind).toBe('unconfirmed')
    expect(importFailure(new ApiError('x', 502)).kind).toBe('unconfirmed')
  })

  it('maps the rest by status', () => {
    expect(importFailure(new ApiError('x', 401)).kind).toBe('unauthorized')
    expect(importFailure(new ApiError('x', 403)).kind).toBe('forbidden')
    expect(importFailure(new ApiError('x', 0)).message).toBe(TIMEOUT_TEXT)
    expect(importFailure(new ApiTimeoutError(35_000)).message).toBe(TIMEOUT_TEXT)
    expect(importFailure(new TypeError('Failed to fetch')).message).toBe(TIMEOUT_TEXT)
    expect(importFailure(new ApiError('boom', 500)).message).toBe(GENERIC_FAILURE_TEXT)
    expect(importFailure(new Error('x')).message).toBe(GENERIC_FAILURE_TEXT)
  })
})

import { describe, expect, it } from 'vitest'

import { ApiError } from '../../../core/services/api.service'
import { classifyLink, previewErrorState, waitMessage } from './embedDialog.logic'

describe('classifyLink', () => {
  it('classifies a YouTube address without a request', () => {
    expect(classifyLink('https://youtu.be/dQw4w9WgXcQ?t=42')).toEqual({
      kind: 'youtube',
      id: 'dQw4w9WgXcQ',
      start: 42,
    })
  })

  it('classifies other http(s) addresses as web', () => {
    expect(classifyLink(' https://dev.to/a ')).toEqual({ kind: 'web', url: 'https://dev.to/a' })
    expect(classifyLink('http://example.com')).toEqual({ kind: 'web', url: 'http://example.com/' })
  })

  it('refuses everything else', () => {
    expect(classifyLink('')).toEqual({ kind: 'empty' })
    expect(classifyLink('   ')).toEqual({ kind: 'empty' })
    expect(classifyLink('javascript:alert(1)')).toEqual({ kind: 'invalid' })
    expect(classifyLink('example.com')).toEqual({ kind: 'invalid' })
    expect(classifyLink('https://u:p@example.com')).toEqual({ kind: 'invalid' })
  })
})

describe('previewErrorState', () => {
  it('maps 422, 429, 400 and status 0', () => {
    expect(previewErrorState(new ApiError('No preview is available for this link', 422)).kind).toBe(
      'unavailable',
    )
    expect(previewErrorState(new ApiError('bad', 400))).toEqual({
      kind: 'invalid',
      message: 'bad',
    })
    expect(previewErrorState(new ApiError('slow', 429, 3000))).toEqual({
      kind: 'rate-limited',
      message: 'Try again in 3 seconds.',
      waitMs: 3000,
    })
    expect(previewErrorState(new ApiError('x', 0))).toEqual({
      kind: 'offline',
      message: "Couldn't reach the server.",
    })
    expect(previewErrorState(new Error('boom')).kind).toBe('offline')
  })

  it('maps 503 to a wait, 403, 401, 413 and a missing endpoint', () => {
    const busy = previewErrorState(new ApiError('busy', 503, 5000))

    expect(busy.kind).toBe('rate-limited')
    expect(busy.kind === 'rate-limited' && busy.waitMs).toBe(5000)
    expect(busy.message).toContain('Try again in 5 seconds.')
    expect(previewErrorState(new ApiError('no', 403))).toEqual({
      kind: 'forbidden',
      message: "You can't add previews on this account.",
    })
    expect(previewErrorState(new ApiError('no', 401)).kind).toBe('session')
    expect(previewErrorState(new ApiError('big', 413)).kind).toBe('invalid')
    expect(previewErrorState(new ApiError('HTTP 404', 404)).kind).toBe('unavailable')
  })

  it('uses one second when 429 carries no Retry-After', () => {
    expect(waitMessage(1000)).toBe('Try again in 1 second.')
    expect(previewErrorState(new ApiError('slow', 429))).toMatchObject({ waitMs: 1000 })
  })
})

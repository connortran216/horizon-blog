import { describe, expect, it } from 'vitest'

import {
  ALLOWED_AVATAR_MIME_TYPES,
  AVATAR_UPLOAD_LIMIT_BYTES,
} from '../../core/types/profile.types'
import {
  describePostMediaLimits,
  isAllowedMediaUpload,
  validatePostMediaFile,
} from './media.upload'

const MB = 1024 * 1024
const fileOfSize = (name: string, type: string, size: number): File => {
  const file = new File(['image'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('media upload allowlist', () => {
  it.each([
    ['cover.jpg', 'image/jpeg'],
    ['cover.png', 'image/png'],
    ['cover.webp', 'image/webp'],
    ['loop.gif', 'image/gif'],
  ])('accepts %s', (name, type) => {
    expect(isAllowedMediaUpload(new File(['image'], name, { type }))).toBe(true)
  })

  it.each([
    ['diagram.svg', 'image/svg+xml'],
    ['diagram.svg', 'application/octet-stream'],
    ['photo.bmp', 'image/bmp'],
    ['photo.heic', 'image/heic'],
  ])('rejects %s with %s', (name, type) => {
    expect(isAllowedMediaUpload(new File(['image'], name, { type }))).toBe(false)
  })

  it('describes the limits for users', () => {
    expect(describePostMediaLimits()).toBe('JPEG, PNG, WebP or GIF, up to 10 MB')
  })

  it('accepts a file of exactly 10 MB', () => {
    expect(validatePostMediaFile(fileOfSize('a.gif', 'image/gif', 10 * MB))).toBeNull()
  })

  it('refuses a file of 10 MB + 1 byte', () => {
    expect(validatePostMediaFile(fileOfSize('a.gif', 'image/gif', 10 * MB + 1))).toBe(
      'This image is 10.0 MB. Images can be up to 10 MB.',
    )
  })

  it('refuses a file over 10 MB with its size and the limit', () => {
    const message = validatePostMediaFile(fileOfSize('a.png', 'image/png', 12.4 * MB))
    expect(message).toBe('This image is 12.4 MB. Images can be up to 10 MB.')
  })

  it('refuses an unsupported type with the allowed formats', () => {
    expect(validatePostMediaFile(fileOfSize('a.svg', 'image/svg+xml', 1000))).toBe(
      "This file type can't be added. Use JPEG, PNG, WebP or GIF.",
    )
  })

  it('keeps avatar limits at JPEG/PNG and 5 MB', () => {
    expect([...ALLOWED_AVATAR_MIME_TYPES]).toEqual(['image/jpeg', 'image/png'])
    expect(AVATAR_UPLOAD_LIMIT_BYTES).toBe(5 * MB)
  })
})

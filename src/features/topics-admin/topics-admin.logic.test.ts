import { describe, expect, it } from 'vitest'
import { ApiError } from '../../core/services/api.service'
import type { AdminTopic } from './topics-admin.types'
import { changedFields, topicAdminErrorCopy, validateTopicDraft } from './topics-admin.logic'

const topic: AdminTopic = {
  id: 4,
  slug: 'ai',
  name: 'AI',
  description: 'Machine learning and agents.',
  hidden: false,
  post_count: 3,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
}

describe('validateTopicDraft', () => {
  it('trims and accepts a valid draft', () => {
    expect(
      validateTopicDraft({ name: '  Data  ', description: ' About data. ', slug: ' data ' }),
    ).toEqual({
      valid: true,
      values: { name: 'Data', description: 'About data.', slug: 'data' },
      errors: {},
    })
  })

  it('rejects blank and over-long name and description', () => {
    const blank = validateTopicDraft({ name: '   ', description: '', slug: '' })
    expect(blank.valid).toBe(false)
    expect(blank.errors).toEqual({ name: 'Enter a name.', description: 'Enter a description.' })

    const long = validateTopicDraft({
      name: 'n'.repeat(65),
      description: 'd'.repeat(2001),
      slug: '',
    })
    expect(long.errors).toEqual({
      name: 'Use 64 characters or fewer.',
      description: 'Use 2,000 characters or fewer.',
    })
    expect(
      validateTopicDraft({ name: 'n'.repeat(64), description: 'd'.repeat(2000), slug: '' }).valid,
    ).toBe(true)
  })

  it('rejects a slug with uppercase, spaces, double hyphens or 65 characters', () => {
    for (const slug of ['Data', 'big data', 'big--data', '-data', 'data-', 'a'.repeat(65)]) {
      const result = validateTopicDraft({ name: 'N', description: 'D', slug })
      expect(result.valid).toBe(false)
      expect(result.errors.slug).toBe(
        'Use lowercase letters, digits and single hyphens, like data-engineering.',
      )
    }
  })

  it('accepts an empty slug', () => {
    const result = validateTopicDraft({ name: 'N', description: 'D', slug: '   ' })
    expect(result.valid).toBe(true)
    expect(result.values.slug).toBe('')
  })
})

describe('changedFields', () => {
  it('sends only the changed fields and never the slug', () => {
    expect(changedFields(topic, { name: 'AI & ML', description: topic.description })).toEqual({
      name: 'AI & ML',
    })
    expect(changedFields(topic, { name: 'AI', description: 'New text.' })).toEqual({
      description: 'New text.',
    })
    const both = changedFields(topic, { name: 'X', description: 'Y' })
    expect(both).toEqual({ name: 'X', description: 'Y' })
    expect(both).not.toHaveProperty('slug')
  })

  it('returns null when nothing changed (trimmed values compared)', () => {
    expect(changedFields(topic, { name: ' AI ', description: ` ${topic.description} ` })).toBeNull()
  })
})

describe('topicAdminErrorCopy', () => {
  it('maps each contract error to its copy and field', () => {
    const copy = (status: number, message: string, slugGiven = false) =>
      topicAdminErrorCopy(new ApiError(message, status), { slugGiven })

    expect(copy(400, 'invalid topic: name is required')).toEqual({
      field: 'name',
      message: 'Enter a name.',
    })
    expect(copy(400, 'invalid topic: name must be at most 64 characters')).toEqual({
      field: 'name',
      message: 'Use 64 characters or fewer.',
    })
    expect(copy(400, 'invalid topic: description is required')).toEqual({
      field: 'description',
      message: 'Enter a description.',
    })
    expect(copy(400, 'invalid topic: description must be at most 2000 characters')).toEqual({
      field: 'description',
      message: 'Use 2,000 characters or fewer.',
    })
    expect(copy(400, 'invalid topic: slug must match ^[a-z0-9]+(-[a-z0-9]+)*$').field).toBe('slug')
    expect(copy(400, 'invalid topic: slug must be at most 64 characters').field).toBe('slug')
    expect(copy(400, 'invalid topic: slug cannot be derived from name; send a slug')).toEqual({
      field: 'slug',
      message: 'This name has no letters or digits to make an address from. Enter an address.',
    })
    expect(copy(409, 'Topic already exists')).toEqual({
      field: 'name',
      message: 'A topic with this name or address already exists.',
    })
    expect(copy(409, 'Topic already exists', true).field).toBe('slug')
    expect(copy(404, 'Topic not found')).toEqual({
      field: 'form',
      message: 'This topic no longer exists.',
    })
    expect(copy(403, 'Forbidden')).toEqual({
      field: 'form',
      message: 'Your account can no longer manage topics.',
    })
  })

  it('falls back to the server text for an unknown 400', () => {
    for (const text of [
      'Invalid request data: Key: x',
      'invalid topic: no fields to update',
      'Topic slug cannot be changed',
    ]) {
      expect(topicAdminErrorCopy(new ApiError(text, 400))).toEqual({ field: 'form', message: text })
    }
  })

  it('uses the generic save failure for anything else', () => {
    const generic = { field: 'form', message: 'The change could not be saved. Try again.' }
    expect(topicAdminErrorCopy(new ApiError('HTTP 500', 500))).toEqual(generic)
    expect(topicAdminErrorCopy(new Error('network'))).toEqual(generic)
  })
})

import { ApiError } from '../../core/services/api.service'
import type { AdminTopic, UpdateTopicInput } from './topics-admin.types'

export const TOPIC_NAME_MAX = 64
export const TOPIC_DESCRIPTION_MAX = 2000
export const TOPIC_SLUG_MAX = 64
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export type TopicFormField = 'name' | 'slug' | 'description'

export interface TopicDraft {
  name: string
  description: string
  slug: string
}

export type TopicFieldErrors = Partial<Record<TopicFormField, string>>

export interface TopicValidation {
  valid: boolean
  values: TopicDraft
  errors: TopicFieldErrors
}

export const TOPIC_GONE_MESSAGE = 'This topic no longer exists.'

const COPY = {
  nameRequired: 'Enter a name.',
  nameTooLong: 'Use 64 characters or fewer.',
  descriptionRequired: 'Enter a description.',
  descriptionTooLong: 'Use 2,000 characters or fewer.',
  slugFormat: 'Use lowercase letters, digits and single hyphens, like data-engineering.',
  slugNotDerivable: 'This name has no letters or digits to make an address from. Enter an address.',
  conflict: 'A topic with this name or address already exists.',
  gone: TOPIC_GONE_MESSAGE,
  denied: 'Your account can no longer manage topics.',
  saveFailed: 'The change could not be saved. Try again.',
} as const

const length = (value: string): number => Array.from(value).length

export const validateTopicDraft = (draft: TopicDraft): TopicValidation => {
  const values: TopicDraft = {
    name: draft.name.trim(),
    description: draft.description.trim(),
    slug: draft.slug.trim(),
  }
  const errors: TopicFieldErrors = {}

  if (values.name === '') errors.name = COPY.nameRequired
  else if (length(values.name) > TOPIC_NAME_MAX) errors.name = COPY.nameTooLong

  if (values.description === '') errors.description = COPY.descriptionRequired
  else if (length(values.description) > TOPIC_DESCRIPTION_MAX) {
    errors.description = COPY.descriptionTooLong
  }

  if (
    values.slug !== '' &&
    (values.slug.length > TOPIC_SLUG_MAX || !SLUG_PATTERN.test(values.slug))
  ) {
    errors.slug = COPY.slugFormat
  }

  return { valid: Object.keys(errors).length === 0, values, errors }
}

/**
 * The smallest PATCH body for an edit, compared on trimmed values. Never
 * carries the slug: the backend refuses any body that does. `null` means
 * nothing changed, and the caller sends no request (an empty patch is a 400).
 */
export const changedFields = (
  original: AdminTopic,
  draft: Pick<TopicDraft, 'name' | 'description'>,
): UpdateTopicInput | null => {
  const name = draft.name.trim()
  const description = draft.description.trim()
  const patch: UpdateTopicInput = {}
  if (name !== original.name) patch.name = name
  if (description !== original.description) patch.description = description
  return Object.keys(patch).length === 0 ? null : patch
}

export interface TopicErrorCopy {
  field: TopicFormField | 'form'
  message: string
}

const DETAIL_PREFIX = 'invalid topic: '

export const topicAdminErrorCopy = (
  error: unknown,
  context: { slugGiven?: boolean } = {},
): TopicErrorCopy => {
  if (!(error instanceof ApiError)) return { field: 'form', message: COPY.saveFailed }

  if (error.status === 403) return { field: 'form', message: COPY.denied }
  if (error.status === 404) return { field: 'form', message: COPY.gone }
  if (error.status === 409) {
    return { field: context.slugGiven ? 'slug' : 'name', message: COPY.conflict }
  }

  if (error.status === 400) {
    const detail = error.message.startsWith(DETAIL_PREFIX)
      ? error.message.slice(DETAIL_PREFIX.length)
      : null
    if (detail === 'name is required') return { field: 'name', message: COPY.nameRequired }
    if (detail?.startsWith('name must be at most')) {
      return { field: 'name', message: COPY.nameTooLong }
    }
    if (detail === 'description is required') {
      return { field: 'description', message: COPY.descriptionRequired }
    }
    if (detail?.startsWith('description must be at most')) {
      return { field: 'description', message: COPY.descriptionTooLong }
    }
    if (detail?.startsWith('slug cannot be derived')) {
      return { field: 'slug', message: COPY.slugNotDerivable }
    }
    if (detail?.startsWith('slug must')) return { field: 'slug', message: COPY.slugFormat }
    return { field: 'form', message: error.message }
  }

  return { field: 'form', message: COPY.saveFailed }
}

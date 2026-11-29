import { isTopicSlug, toPublicTopicPath } from '../../core'
import { ApiError } from '../../core/services/api.service'
import type { AdminTopic, UpdateTopicInput } from './topics-admin.types'

export const TOPIC_NAME_MAX = 64
export const TOPIC_DESCRIPTION_MAX = 2000
export const TOPIC_SLUG_MAX = 64
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** The page address of a topic; a slug the backend should never send is shown as is, not thrown on. */
export const topicAddress = (slug: string): string =>
  isTopicSlug(slug) ? toPublicTopicPath(slug) : slug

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
  conflict: 'A topic with this name or address already exists. Names are compared ignoring case.',
  gone: TOPIC_GONE_MESSAGE,
  denied: 'Your account can no longer manage topics.',
  signedOut: 'Your session has ended. Sign in again, then retry.',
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
const GATEWAY_PREFIX = 'Invalid request data:'

export interface TopicErrorContext {
  /** The topics the client holds, used to tell which field a 409 is about. */
  topics?: readonly AdminTopic[]
  /** The submitted name (create or rename) and address (create only). */
  name?: string
  slug?: string
  /** The topic being renamed; it never conflicts with itself. */
  selfId?: number
}

/**
 * The backend answers 409 for a taken name (compared ignoring case) and for a
 * taken address alike, so the field is decided from the list already held:
 * another topic's name, else another topic's address, else the form.
 */
const conflictField = (context: TopicErrorContext): TopicErrorCopy['field'] => {
  const others = (context.topics ?? []).filter((topic) => topic.id !== context.selfId)
  const name = context.name?.trim().toLowerCase()
  const slug = context.slug?.trim()
  if (name && others.some((topic) => topic.name.toLowerCase() === name)) return 'name'
  if (slug && others.some((topic) => topic.slug === slug)) return 'slug'
  return 'form'
}

export const topicAdminErrorCopy = (
  error: unknown,
  context: TopicErrorContext = {},
): TopicErrorCopy => {
  if (!(error instanceof ApiError)) return { field: 'form', message: COPY.saveFailed }

  if (error.status === 401) return { field: 'form', message: COPY.signedOut }
  if (error.status === 403) return { field: 'form', message: COPY.denied }
  if (error.status === 404) return { field: 'form', message: COPY.gone }
  if (error.status === 409) return { field: conflictField(context), message: COPY.conflict }

  if (error.status === 400) {
    if (error.message.startsWith(GATEWAY_PREFIX)) {
      return { field: 'form', message: COPY.saveFailed }
    }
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

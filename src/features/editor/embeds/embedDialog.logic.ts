/**
 * The rules of the "Embed a link" dialog that need no DOM: what a typed address is, and what each
 * failed preview request means for the writer. A failed preview never blocks writing: every state
 * that is not a success still offers the plain link.
 */

import { ApiError } from '../../../core/services/api.service'
import { parseYouTubeUrl, validateHttpUrl } from '../../../core/utils/embed-blocks.mjs'
import { rateLimitWaitMs } from '../../search/search.logic'

export type LinkClassification =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'youtube'; id: string; start?: number }
  | { kind: 'web'; url: string }

export const classifyLink = (value: string): LinkClassification => {
  const text = value.trim()

  if (!text) {
    return { kind: 'empty' }
  }

  const url = validateHttpUrl(text)

  if (!url) {
    return { kind: 'invalid' }
  }

  const video = parseYouTubeUrl(text)

  if (video) {
    return { kind: 'youtube', ...video }
  }

  return { kind: 'web', url }
}

export const INVALID_LINK_MESSAGE = 'Enter a full address starting with https://.'
export const NO_PREVIEW_MESSAGE = 'No preview is available for this link.'
export const FORBIDDEN_MESSAGE = "You can't add previews on this account."
export const OFFLINE_MESSAGE = "Couldn't reach the server."
export const SESSION_MESSAGE = 'Sign in again to add previews.'
export const BUSY_MESSAGE = 'Link previews are busy, try again shortly.'

export type PreviewErrorState =
  /** 400: the server's reason, under the field. */
  | { kind: 'invalid'; message: string }
  /** 422, and every other answer that means "this link has no preview" (404 before the backend ships). */
  | { kind: 'unavailable'; message: string }
  /** 429 and 503: wait, then try again; the plain link stays available. */
  | { kind: 'rate-limited'; message: string; waitMs: number }
  | { kind: 'forbidden'; message: string }
  | { kind: 'session'; message: string }
  /** Status 0: no response was received. */
  | { kind: 'offline'; message: string }

export const waitMessage = (waitMs: number): string => {
  const seconds = Math.max(1, Math.ceil(waitMs / 1000))

  return `Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
}

export const previewErrorState = (error: unknown): PreviewErrorState => {
  if (!(error instanceof ApiError)) {
    return { kind: 'offline', message: OFFLINE_MESSAGE }
  }

  switch (error.status) {
    case 0:
      return { kind: 'offline', message: OFFLINE_MESSAGE }
    case 400:
      return { kind: 'invalid', message: error.message || INVALID_LINK_MESSAGE }
    case 401:
      return { kind: 'session', message: SESSION_MESSAGE }
    case 403:
      return { kind: 'forbidden', message: FORBIDDEN_MESSAGE }
    case 413:
      return { kind: 'invalid', message: INVALID_LINK_MESSAGE }
    case 429: {
      const waitMs = rateLimitWaitMs(error)

      return { kind: 'rate-limited', message: waitMessage(waitMs), waitMs }
    }
    case 503: {
      const waitMs = rateLimitWaitMs(error)

      return { kind: 'rate-limited', message: `${BUSY_MESSAGE} ${waitMessage(waitMs)}`, waitMs }
    }
    default:
      return { kind: 'unavailable', message: NO_PREVIEW_MESSAGE }
  }
}

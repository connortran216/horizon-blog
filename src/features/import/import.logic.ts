/**
 * Import rules that need no React: what the client refuses before any request (mirroring the
 * server's limits for fast feedback; the server stays the authority), how a result becomes the
 * report the editor shows, how long a wait lasts, and the copy for each of them.
 */

import { ApiError, ApiTimeoutError } from '../../core/services/api.service'
import { ORIGINAL_URL_MAX_LENGTH } from '../../core/utils/original-source.mjs'
import type { ApiImportResult, ImportReport } from './import.types'

export const IMPORT_URL_MAX_LENGTH = ORIGINAL_URL_MAX_LENGTH
/** The server refuses a file of more than 1 MiB. */
export const IMPORT_FILE_MAX_BYTES = 1024 * 1024
export const IMPORT_FILE_EXTENSIONS = ['.md', '.markdown', '.txt'] as const
/** Value of the file input's `accept`. */
export const IMPORT_FILE_ACCEPT = IMPORT_FILE_EXTENSIONS.join(',')
/** The most skipped images the editor notice lists. */
export const IMPORT_REPORT_MAX_SKIPPED = 20
/** The link import gets longer than the default 10 s: the server may run for 25 s. */
export const IMPORT_URL_TIMEOUT_MS = 35_000

/** Waits are shown as asked for, but never shorter than a second or longer than this. */
const WAIT_MIN_MS = 1000
const WAIT_MAX_MS = 15 * 60 * 1000
/** 429 and 503 without a usable `Retry-After`. The server sends one for both. */
const RATE_LIMIT_DEFAULT_MS = 60_000
const BUSY_DEFAULT_MS = 5000

export const URL_INVALID_TEXT = 'Enter a full address starting with https://.'
export const URL_USER_INFO_TEXT = "Addresses with a user name or password can't be imported."
export const URL_PORT_TEXT = 'Only the standard web ports can be used.'
export const URL_TOO_LONG_TEXT = 'This address is too long.'
export const FILE_TYPE_TEXT = 'Choose a .md, .markdown or .txt file.'
export const FILE_EMPTY_TEXT = 'This file is empty.'
export const FILE_REFUSED_TEXT = "We couldn't import this file. Check it and try again."
export const FILE_REQUIRED_TEXT = 'Choose a Markdown file to import.'
export const OWNERSHIP_REQUIRED_TEXT = 'Confirm that you wrote this article to import it.'
export const TIMEOUT_TEXT =
  'The import took too long to answer. Check your drafts before trying again.'
export const GENERIC_FAILURE_TEXT = "We couldn't import this right now. Try again in a moment."
export const FORBIDDEN_TEXT = "You don't have permission to import posts."
export const ABORTED_TEXT =
  'Stopped waiting. If the import had already finished, the draft is in your profile under Drafts.'

/** A field's error: the sentence to show, or null when the value is acceptable. */
export type FieldError = string | null

const isHttpAddress = (url: URL): boolean => url.protocol === 'http:' || url.protocol === 'https:'

/**
 * The link rules shared by the link field and the optional original address: an absolute
 * http(s) address, no user name or password, a default port, at most 2048 characters.
 */
const validateAddress = (value: string): FieldError => {
  const address = value.trim()
  if (address.length === 0) return URL_INVALID_TEXT
  // The server counts bytes, so a non-ASCII address is measured the same way.
  if (new TextEncoder().encode(address).length > IMPORT_URL_MAX_LENGTH) return URL_TOO_LONG_TEXT

  let url: URL
  try {
    url = new URL(address)
  } catch {
    return URL_INVALID_TEXT
  }
  if (!isHttpAddress(url) || url.hostname === '') return URL_INVALID_TEXT
  if (url.username !== '' || url.password !== '') return URL_USER_INFO_TEXT
  if (url.port !== '' && url.port !== '80' && url.port !== '443') return URL_PORT_TEXT

  return null
}

export const validateImportUrl = (value: string): FieldError => validateAddress(value)

/** The optional "where it was first published" address: empty is fine. */
export const validateOriginalUrl = (value: string): FieldError =>
  value.trim().length === 0 ? null : validateAddress(value)

export interface ImportFile {
  name: string
  size: number
}

export const validateMarkdownFile = (file: ImportFile): FieldError => {
  const name = file.name.toLowerCase()
  if (!IMPORT_FILE_EXTENSIONS.some((extension) => name.endsWith(extension))) return FILE_TYPE_TEXT
  if (file.size <= 0) return FILE_EMPTY_TEXT
  if (file.size > IMPORT_FILE_MAX_BYTES) {
    // Never "1.0 MB" next to a limit of 1 MB: a file over the limit is at least 1.1.
    const megabytes = Math.max(1.1, Math.round((file.size / IMPORT_FILE_MAX_BYTES) * 10) / 10)

    return `This file is ${megabytes.toFixed(1)} MB. Files can be up to 1 MB.`
  }

  return null
}

/** The host a link points at, for the editor notice. Falls back to the text itself. */
export const hostOfAddress = (value: string): string => {
  try {
    return new URL(value.trim()).hostname.replace(/^www\./, '')
  } catch {
    return value.trim()
  }
}

const SKIP_REASONS: Record<string, string> = {
  blocked: "the address isn't allowed",
  fetch_failed: "it couldn't be downloaded",
  too_large: 'it is larger than 10 MB',
  unsupported_type: "it isn't a JPEG, PNG, WebP or GIF",
  decode_failed: 'the file is damaged',
  limit_reached: 'only 20 images are imported',
  time_budget: 'the import ran out of time',
  not_absolute: "the address isn't a web address",
  unsupported_scheme: "the address isn't a web address",
  storage_unavailable: 'storage was unavailable',
}
const UNKNOWN_REASON_TEXT = "it couldn't be imported"

const hasReason = (reason: string): boolean =>
  Object.prototype.hasOwnProperty.call(SKIP_REASONS, reason)

const knownReason = (reason: unknown): string =>
  typeof reason === 'string' && hasReason(reason) ? reason : 'unknown'

/** The reason as a phrase to follow the address: unknown values get the generic one. */
export const skipReasonText = (reason: string): string =>
  hasReason(reason) ? SKIP_REASONS[reason] : UNKNOWN_REASON_TEXT

/** An address from the page can be of any length; the notice never shows more than this. */
const DISPLAYED_ADDRESS_MAX = 300
const clampAddress = (value: string): string =>
  value.length > DISPLAYED_ADDRESS_MAX ? `${value.slice(0, DISPLAYED_ADDRESS_MAX)}...` : value

/** Line breaks and bidirectional controls would let a file name or host rearrange its own line. */
// eslint-disable-next-line no-control-regex
const UNSAFE_LABEL = /[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g
const SOURCE_LABEL_MAX = 300

const cleanLabel = (value: string): string =>
  value.replace(UNSAFE_LABEL, '').slice(0, SOURCE_LABEL_MAX)

export const toImportReport = (result: ApiImportResult, sourceLabel: string): ImportReport => {
  const skipped = result.images.filter((image) => image.status === 'skipped')

  return {
    postId: result.post.id,
    sourceLabel: cleanLabel(sourceLabel) || 'your file',
    skipped: skipped.slice(0, IMPORT_REPORT_MAX_SKIPPED).map((image) => ({
      sourceUrl: clampAddress(image.source_url),
      reason: knownReason(image.reason),
    })),
    skippedCount: skipped.length,
    importedCount: result.images.length - skipped.length,
  }
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/** Router state is not trusted: only a report of exactly this shape reaches the editor. */
export const isImportReport = (value: unknown): value is ImportReport => {
  if (typeof value !== 'object' || value === null) return false
  const report = value as Record<string, unknown>
  if (!Number.isSafeInteger(report.postId) || (report.postId as number) <= 0) return false
  if (typeof report.sourceLabel !== 'string' || report.sourceLabel.length === 0) return false
  if (
    report.sourceLabel.length > SOURCE_LABEL_MAX ||
    cleanLabel(report.sourceLabel) !== report.sourceLabel
  ) {
    return false
  }
  if (!isCount(report.importedCount) || !isCount(report.skippedCount)) return false
  if (!Array.isArray(report.skipped) || report.skipped.length > IMPORT_REPORT_MAX_SKIPPED) {
    return false
  }
  if (report.skippedCount < report.skipped.length) return false

  return report.skipped.every((item: unknown) => {
    const entry = item as Record<string, unknown> | null

    return (
      typeof entry === 'object' &&
      entry !== null &&
      typeof entry.sourceUrl === 'string' &&
      entry.sourceUrl.length <= DISPLAYED_ADDRESS_MAX + 3 &&
      typeof entry.reason === 'string'
    )
  })
}

export type ImportWaitStage = 'fetching' | 'images' | 'almost'

export const IMPORT_STAGE_TEXT: Record<ImportWaitStage, string> = {
  fetching: 'Fetching the page',
  images: 'Bringing the images over',
  almost: 'Almost done. Large articles take up to 30 seconds.',
}

export const importWaitStage = (elapsedMs: number): ImportWaitStage =>
  elapsedMs >= 20_000 ? 'almost' : elapsedMs >= 5000 ? 'images' : 'fetching'

/** "5 minutes", "1 minute", or seconds under a minute; never "0 seconds". */
const waitPhrase = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000))
  if (seconds >= 60) {
    const minutes = Math.ceil(seconds / 60)

    return `${minutes} minute${minutes === 1 ? '' : 's'}`
  }

  return `${seconds} second${seconds === 1 ? '' : 's'}`
}

export const rateLimitText = (ms: number): string => `You can import again in ${waitPhrase(ms)}.`
export const busyText = (ms: number): string =>
  `Imports are busy right now. Try again in ${waitPhrase(ms)}.`

/** How long a 429 or 503 asks the writer to wait: its `Retry-After`, bounded, or a default. */
export const importWaitMs = (error: ApiError): number => {
  const fallback = error.status === 503 ? BUSY_DEFAULT_MS : RATE_LIMIT_DEFAULT_MS
  const asked = error.retryAfterMs ?? fallback

  return Math.min(Math.max(asked, WAIT_MIN_MS), WAIT_MAX_MS)
}

/**
 * A 201 this client cannot read. The draft may exist, so it is told apart from a plain failure:
 * the page says to check the drafts and never suggests trying again at once.
 */
export class ImportResponseError extends Error {
  constructor() {
    super('The import answered with something unexpected')
    this.name = 'ImportResponseError'
  }
}

export type ImportFailureKind =
  | 'field'
  | 'rejected'
  | 'rate-limited'
  | 'busy'
  | 'forbidden'
  | 'unauthorized'
  | 'timeout'
  | 'unconfirmed'
  | 'failed'

export interface ImportFailure {
  kind: ImportFailureKind
  /** The sentence to show. */
  message: string
  /** Only for `rate-limited` and `busy`: how long the next import must wait. */
  waitMs?: number
}

/** The server's own sentence when it sent one; a bare `HTTP 413` is not one. */
const serverText = (error: ApiError, fallback: string): string =>
  error.message.length > 0 && !/^HTTP \d+$/.test(error.message) ? error.message : fallback

const FIELD_FALLBACK: Record<number, string> = {
  400: URL_INVALID_TEXT,
  413: 'This file is too large. Files can be up to 1 MB.',
  415: FILE_TYPE_TEXT,
}

/**
 * What a failed request means for the page. Decided by status and headers; the message text is only
 * shown, never branched on.
 */
export const importFailure = (error: unknown, route: 'link' | 'file' = 'link'): ImportFailure => {
  if (error instanceof ApiTimeoutError) return { kind: 'timeout', message: TIMEOUT_TEXT }
  // The answer cannot be read, so the draft may exist: check the drafts, never retry at once.
  if (error instanceof ImportResponseError) return { kind: 'unconfirmed', message: TIMEOUT_TEXT }
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400:
        // The file route answers 400 for a missing file, a file that is not UTF-8 and an
        // original address that is not public, and the three cannot be told apart without
        // reading the message. So it is shown for the form as a whole, not under one field.
        return route === 'file'
          ? { kind: 'rejected', message: serverText(error, FILE_REFUSED_TEXT) }
          : { kind: 'field', message: serverText(error, FIELD_FALLBACK[400]) }
      case 413:
      case 415:
        return { kind: 'field', message: serverText(error, FIELD_FALLBACK[error.status]) }
      case 422:
        return { kind: 'rejected', message: serverText(error, "We couldn't import this address.") }
      case 429: {
        const waitMs = importWaitMs(error)

        return { kind: 'rate-limited', message: rateLimitText(waitMs), waitMs }
      }
      case 503: {
        const waitMs = importWaitMs(error)

        return { kind: 'busy', message: busyText(waitMs), waitMs }
      }
      case 401:
        return { kind: 'unauthorized', message: '' }
      case 403:
        return { kind: 'forbidden', message: FORBIDDEN_TEXT }
      case 0:
        return { kind: 'timeout', message: TIMEOUT_TEXT }
      // A proxy that gave up says nothing about the server: the import may have finished.
      case 502:
      case 504:
        return { kind: 'unconfirmed', message: TIMEOUT_TEXT }
      default:
        return { kind: 'failed', message: GENERIC_FAILURE_TEXT }
    }
  }
  // A fetch that never reached the server rejects with a TypeError rather than an ApiError.
  if (error instanceof TypeError) return { kind: 'timeout', message: TIMEOUT_TEXT }

  return { kind: 'failed', message: GENERIC_FAILURE_TEXT }
}

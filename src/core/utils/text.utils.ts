/**
 * Text chosen by someone else (an app name, model output) can carry bidi overrides or other
 * invisible controls that reorder what the reader sees. Format (\p{Cf}) and control characters
 * are removed.
 */
export const cleanAppText = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\p{Cf}\p{Cc}]/gu, '').trim() : ''

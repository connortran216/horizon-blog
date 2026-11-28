import { normalizeRedirectTo } from './googleSso'

/**
 * Where to send a reader after sign-in when the router state is gone.
 *
 * The emailed verification link opens a fresh document, so the `from` state
 * that carried the destination through register -> verify is lost. Local
 * storage (not session storage) is used because a mail client may open that
 * link in a new tab; a link opened on another device still lands on Home.
 * Every value passes through `normalizeRedirectTo`, which only returns a
 * path that does not start with `//` or `/\`, so a stored value is a
 * same-origin path. It is cleared on sign-in, sign-out and when a new
 * visit has no destination.
 */
const STORAGE_KEY = 'horizon.auth.returnTo'

export const rememberReturnDestination = (path?: string | null): void => {
  const destination = normalizeRedirectTo(path)
  if (destination === '/') {
    clearReturnDestination()
    return
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, destination)
  } catch {
    // Storage unavailable: the reader simply lands on Home after sign-in.
  }
}

export const readReturnDestination = (): string | null => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    const destination = normalizeRedirectTo(stored)
    return destination === '/' ? null : destination
  } catch {
    return null
  }
}

export const clearReturnDestination = (): void => {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear.
  }
}

/**
 * The router state "Sign in" should carry after email verification: the
 * destination from router state when it is valid, else the remembered one,
 * else nothing (the reader lands on Home).
 */
export const resolveSignInState = (
  fromState?: string | null,
  remembered?: string | null,
): { from: string } | undefined => {
  for (const candidate of [fromState, remembered]) {
    const destination = normalizeRedirectTo(candidate)
    if (destination !== '/') {
      return { from: destination }
    }
  }
  return undefined
}

import {
  LANGUAGE_PRIORITY_STORAGE_KEY,
  parseLanguagePriority,
  type LanguagePriority,
} from './language-priority'

const getDefaultStorage = (): Storage | undefined => {
  try {
    if (typeof window === 'undefined') return undefined
    return window.localStorage
  } catch {
    return undefined
  }
}

/** A missing, invalid or unreadable value is `both`. */
export const readLanguagePriority = (
  storage: Storage | undefined = getDefaultStorage(),
): LanguagePriority => {
  if (!storage) return 'both'
  try {
    return parseLanguagePriority(storage.getItem(LANGUAGE_PRIORITY_STORAGE_KEY))
  } catch {
    return 'both'
  }
}

/** Never throws: a blocked or full storage keeps the choice in memory only. */
export const writeLanguagePriority = (
  value: LanguagePriority,
  storage: Storage | undefined = getDefaultStorage(),
): void => {
  if (!storage) return
  try {
    storage.setItem(LANGUAGE_PRIORITY_STORAGE_KEY, value)
  } catch {
    // Private mode or blocked storage: the provider keeps the choice for the session.
  }
}

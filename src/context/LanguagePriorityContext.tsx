import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  LANGUAGE_PRIORITY_STORAGE_KEY,
  parseLanguagePriority,
  type LanguagePriority,
} from '../core/utils/language-priority'
import {
  readLanguagePriority,
  writeLanguagePriority,
} from '../core/utils/language-priority.storage'

interface LanguagePriorityContextValue {
  priority: LanguagePriority
  setPriority: (priority: LanguagePriority) => void
}

const LanguagePriorityContext = createContext<LanguagePriorityContextValue | undefined>(undefined)

/**
 * Browser-only language order preference. Guests and signed-in readers share it; other tabs follow
 * through the `storage` event. A failed write keeps the choice for the session in state.
 */
export const LanguagePriorityProvider = ({ children }: { children: ReactNode }) => {
  const [priority, setPriorityState] = useState<LanguagePriority>(() => readLanguagePriority())

  const setPriority = useCallback((next: LanguagePriority) => {
    writeLanguagePriority(next)
    setPriorityState(next)
  }, [])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      // A null key is `localStorage.clear()` in another tab: re-read, which falls back to `both`.
      if (event.key === null) {
        setPriorityState(readLanguagePriority())
        return
      }
      if (event.key !== LANGUAGE_PRIORITY_STORAGE_KEY) return
      setPriorityState(parseLanguagePriority(event.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo(() => ({ priority, setPriority }), [priority, setPriority])

  return (
    <LanguagePriorityContext.Provider value={value}>{children}</LanguagePriorityContext.Provider>
  )
}

const FALLBACK: LanguagePriorityContextValue = { priority: 'both', setPriority: () => undefined }

/** Outside a provider (isolated component tests) the preference is `both` and cannot change. */
export const useLanguagePriority = (): LanguagePriorityContextValue =>
  useContext(LanguagePriorityContext) ?? FALLBACK

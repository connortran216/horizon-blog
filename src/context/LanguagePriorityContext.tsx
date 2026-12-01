import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useAuth } from './AuthContext'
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
 * The signed-in reader's language order, kept in the browser so a reload has it before the account
 * loads; other tabs follow through the `storage` event. A failed write keeps the choice for the
 * session in state.
 *
 * Guests have no language order: they always read `both` (newest first, every language), and a
 * value left in storage by an earlier session is reset once auth has settled on "no user".
 */
export const LanguagePriorityProvider = ({
  children,
  isGuest = false,
}: {
  children: ReactNode
  /** True once auth has settled on "no user". */
  isGuest?: boolean
}) => {
  const [stored, setPriorityState] = useState<LanguagePriority>(() => readLanguagePriority())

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

  useEffect(() => {
    if (isGuest && stored !== 'both') setPriority('both')
  }, [isGuest, stored, setPriority])

  const priority: LanguagePriority = isGuest ? 'both' : stored
  const value = useMemo(() => ({ priority, setPriority }), [priority, setPriority])

  return (
    <LanguagePriorityContext.Provider value={value}>{children}</LanguagePriorityContext.Provider>
  )
}

/** The app's provider: reads the session and treats a settled "no user" as a guest. */
export const SessionLanguagePriorityProvider = ({ children }: { children: ReactNode }) => {
  const { user, isLoading } = useAuth()

  return (
    <LanguagePriorityProvider isGuest={!isLoading && user === null}>
      {children}
    </LanguagePriorityProvider>
  )
}

const FALLBACK: LanguagePriorityContextValue = { priority: 'both', setPriority: () => undefined }

/** Outside a provider (isolated component tests) the preference is `both` and cannot change. */
export const useLanguagePriority = (): LanguagePriorityContextValue =>
  useContext(LanguagePriorityContext) ?? FALLBACK

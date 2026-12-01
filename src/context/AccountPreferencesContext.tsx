import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react'
import { useColorMode, useToast } from '@chakra-ui/react'

import { useAuth } from './AuthContext'
import { useLanguagePriority } from './LanguagePriorityContext'
import { getProfileService } from '../core/di/container'
import { ApiError } from '../core/services/api.service'
import type { PreferencesUpdateInput } from '../core/types/profile-service.types'
import {
  shouldApplyOnSignIn,
  valuesToApplyOnSignIn,
  type AccountTheme,
} from '../features/onboarding/accountSync.logic'

interface AccountPreferencesValue {
  /** Sets the colour mode and, when signed in, writes that one field to the account. */
  chooseTheme: (mode: AccountTheme) => void
}

const AccountPreferencesContext = createContext<AccountPreferencesValue | undefined>(undefined)

/**
 * Keeps the browser's language order and colour mode in step with the signed-in account.
 *
 * Account values are applied once per sign-in, on the first user object of an id that carries the
 * profile fields, and only when the reader has onboarded. The header's theme choice goes through
 * `chooseTheme`: the browser first, then one PATCH when signed in. A failed PATCH keeps the browser
 * value and says so in a toast. The language order is changed from the profile's reading
 * preferences, which saves it itself; storage events are handled by `LanguagePriorityProvider` and
 * never reach the account.
 */
export const AccountPreferencesProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth()
  const { setPriority } = useLanguagePriority()
  const { colorMode, setColorMode } = useColorMode()
  const toast = useToast()
  const appliedForId = useRef<number | null>(null)
  const signedIn = user !== null

  useEffect(() => {
    if (!user) {
      appliedForId.current = null
      return
    }
    if (
      !shouldApplyOnSignIn({
        userId: user.id,
        onboardedAt: user.onboardedAt,
        appliedForId: appliedForId.current,
      })
    ) {
      return
    }
    appliedForId.current = user.id

    const values = valuesToApplyOnSignIn({
      onboardedAt: user.onboardedAt,
      accountLanguage: user.preferredLanguage,
      accountTheme: user.theme,
    })
    if (values.language) setPriority(values.language)
    if (values.theme) setColorMode(values.theme)
  }, [user, setPriority, setColorMode])

  const writeToAccount = useCallback(
    (input: PreferencesUpdateInput) => {
      Promise.resolve()
        .then(() => getProfileService().updatePreferences(input))
        .catch((failure: unknown) => {
          // A 401 is the session flow's to handle; the reader is signed out as they are today.
          if (failure instanceof ApiError && failure.status === 401) return
          console.error('Failed to save preferences:', failure)
          toast({
            title: 'Saved in this browser only',
            description:
              "We couldn't save it to your account. It will be used here until you sign in again.",
            status: 'warning',
            duration: 5000,
            isClosable: true,
          })
        })
    },
    [toast],
  )

  const chooseTheme = useCallback(
    (mode: AccountTheme) => {
      if (mode === colorMode) return
      setColorMode(mode)
      if (signedIn) writeToAccount({ theme: mode })
    },
    [colorMode, setColorMode, signedIn, writeToAccount],
  )

  const value = useMemo(() => ({ chooseTheme }), [chooseTheme])

  return (
    <AccountPreferencesContext.Provider value={value}>
      {children}
    </AccountPreferencesContext.Provider>
  )
}

/**
 * Outside the provider (isolated component tests) the choice stays in the browser, as before.
 */
export const useAccountPreferences = (): AccountPreferencesValue => {
  const context = useContext(AccountPreferencesContext)
  const { setColorMode } = useColorMode()

  return useMemo(() => context ?? { chooseTheme: setColorMode }, [context, setColorMode])
}

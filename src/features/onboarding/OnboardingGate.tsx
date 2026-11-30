/**
 * Opens the onboarding dialog over the current page, once, for a signed-in account whose
 * `onboarded_at` is null. It waits on the auth pages and the editor and never reopens in the same
 * page session after the reader finished, skipped or hit a failed skip.
 */

import { useState } from 'react'
import { useLocation } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { shouldOpenOnboarding } from './accountSync.logic'
import OnboardingDialog from './components/OnboardingDialog'
import { useOnboardingFlow } from './useOnboardingFlow'

const OpenOnboarding = ({ onDone }: { onDone: () => void }) => {
  const flow = useOnboardingFlow({ onDone })
  return <OnboardingDialog isOpen flow={flow} />
}

const OnboardingGate = () => {
  const { status, user } = useAuth()
  const { pathname } = useLocation()
  const [dismissedFor, setDismissedFor] = useState<number | null>(null)

  const open = shouldOpenOnboarding({
    status,
    onboardedAt: user?.onboardedAt,
    pathname,
    dismissed: user !== null && dismissedFor === user.id,
  })

  // The flow state exists only while the dialog is open, so it starts fresh from the account.
  return open ? <OpenOnboarding onDone={() => setDismissedFor(user?.id ?? null)} /> : null
}

export default OnboardingGate

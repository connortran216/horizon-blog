/**
 * The three onboarding steps: what each one saves, and what skipping and finishing send.
 *
 * Continue saves that step's changed fields only; "Skip this step" saves nothing; Finish sends the
 * theme and `complete_onboarding`; closing sends `complete_onboarding` (see `completionPayload`).
 * A failed save keeps the reader on the step with the error.
 */

import { useMemo, useState } from 'react'
import { useColorMode } from '@chakra-ui/react'

import { useAuth } from '../../context/AuthContext'
import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import { getProfileService } from '../../core/di/container'
import { ApiError } from '../../core/services/api.service'
import { MAX_TOPICS_OF_INTEREST } from '../../core/services/profile.service'
import type { UserProfile } from '../../core/types/profile.types'
import type { LanguagePriority } from '../../core/utils/language-priority'
import { completionPayload, type AccountTheme } from './accountSync.logic'
import { useTopicChoices, type TopicChoicesState } from './useTopicChoices'

export const ONBOARDING_STEP_COUNT = 3
export const MIN_NAME_LENGTH = 3
export const MAX_BIO_LENGTH = 500

export const ONBOARDING_ERRORS = {
  name: 'Your name needs at least 3 characters.',
  bio: 'Your bio can be up to 500 characters.',
  hiddenTopic: 'One of these topics is no longer available. We refreshed the list.',
  save: "We couldn't save this step. Check your connection and try again.",
  tooMany: 'Too many changes at once. Try again in a moment.',
} as const

export interface OnboardingFieldErrors {
  name?: string
  bio?: string
}

export const saveErrorMessage = (failure: unknown): string =>
  failure instanceof ApiError && failure.status === 429
    ? ONBOARDING_ERRORS.tooMany
    : ONBOARDING_ERRORS.save

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value) => b.includes(value))

export interface OnboardingFlow {
  step: number
  stepCount: number
  name: string
  bio: string
  setName: (value: string) => void
  setBio: (value: string) => void
  avatarSrc?: string
  avatarError?: string
  isUploadingAvatar: boolean
  uploadAvatar: (file: File) => void
  topics: TopicChoicesState
  retryTopics: () => void
  selectedSlugs: string[]
  toggleTopic: (slug: string) => void
  maxTopics: number
  language: LanguagePriority
  setLanguage: (value: LanguagePriority) => void
  theme: AccountTheme
  setTheme: (value: AccountTheme) => void
  saving: boolean
  error: string | null
  fieldErrors: OnboardingFieldErrors
  /** Saves the step's changed fields and moves on. */
  next: () => void
  skipStep: () => void
  back: () => void
  /** Step 3: theme + complete_onboarding. */
  finish: () => void
  /** Closing: complete_onboarding without a theme. */
  skipAll: () => void
}

export const useOnboardingFlow = ({ onDone }: { onDone: () => void }): OnboardingFlow => {
  const { user, refreshUserProfile } = useAuth()
  const { priority, setPriority } = useLanguagePriority()
  const { colorMode, setColorMode } = useColorMode()
  const choices = useTopicChoices()

  const [step, setStep] = useState(0)
  const [name, setNameState] = useState(user?.username ?? '')
  const [bio, setBioState] = useState(user?.bio ?? '')
  const [avatarSrc, setAvatarSrc] = useState<string | undefined>(user?.avatar)
  const [avatarError, setAvatarError] = useState<string | undefined>(undefined)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(
    () => user?.topicsOfInterest?.map((topic) => topic.slug) ?? [],
  )
  const [language, setLanguage] = useState<LanguagePriority>(priority)
  const [theme, setThemeState] = useState<AccountTheme>(colorMode === 'dark' ? 'dark' : 'light')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<OnboardingFieldErrors>({})
  const [step2Saved, setStep2Saved] = useState(false)
  // The account values as last known, so a step sends only what changed.
  const [account, setAccount] = useState<UserProfile | null>(null)

  const accountLanguage = account?.preferredLanguage ?? user?.preferredLanguage ?? 'both'
  const accountSlugs = useMemo(
    () => (account?.topicsOfInterest ?? user?.topicsOfInterest ?? []).map((topic) => topic.slug),
    [account, user],
  )

  const setName = (value: string) => {
    setNameState(value)
    setFieldErrors((previous) => ({ ...previous, name: undefined }))
  }
  const setBio = (value: string) => {
    setBioState(value)
    setFieldErrors((previous) => ({ ...previous, bio: undefined }))
  }

  const setTheme = (value: AccountTheme) => {
    setThemeState(value)
    setColorMode(value)
  }

  const toggleTopic = (slug: string) => {
    setSelectedSlugs((previous) => {
      if (previous.includes(slug)) return previous.filter((item) => item !== slug)
      return previous.length >= MAX_TOPICS_OF_INTEREST ? previous : [...previous, slug]
    })
  }

  const uploadAvatar = (file: File) => {
    setIsUploadingAvatar(true)
    setAvatarError(undefined)
    getProfileService()
      .uploadAvatar(file)
      .then((updated) => {
        setAvatarSrc(updated.avatarUrl)
        void refreshUserProfile()
      })
      .catch((failure: unknown) => {
        setAvatarError(
          failure instanceof ApiError && failure.status === 413
            ? 'Max 5MB'
            : failure instanceof Error && !(failure instanceof ApiError)
              ? failure.message
              : "We couldn't upload that image. Try again.",
        )
      })
      .finally(() => setIsUploadingAvatar(false))
  }

  const retryTopics = () => {
    void choices.reload()
  }

  /** Runs a save; a 401 ends the dialog (the session flow signs the reader out). */
  const run = async <T>(
    save: () => Promise<T>,
    onFailure: (failure: unknown) => void,
  ): Promise<T | undefined> => {
    setSaving(true)
    setError(null)
    try {
      return await save()
    } catch (failure: unknown) {
      if (failure instanceof ApiError && failure.status === 401) {
        onDone()
        return undefined
      }
      onFailure(failure)
      return undefined
    } finally {
      setSaving(false)
    }
  }

  const saveStepOne = async (): Promise<boolean> => {
    const trimmedName = name.trim()
    const nextErrors: OnboardingFieldErrors = {}
    if (trimmedName.length < MIN_NAME_LENGTH) nextErrors.name = ONBOARDING_ERRORS.name
    if (bio.trim().length > MAX_BIO_LENGTH) nextErrors.bio = ONBOARDING_ERRORS.bio
    if (nextErrors.name || nextErrors.bio) {
      setFieldErrors(nextErrors)
      return false
    }

    const base: UserProfile = account ?? {
      id: user?.id ?? 0,
      name: user?.username ?? '',
      email: user?.email ?? '',
      bio: user?.bio,
      preferredLanguage: accountLanguage,
      theme: user?.theme ?? null,
      onboardedAt: user?.onboardedAt,
      topicsOfInterest: user?.topicsOfInterest ?? [],
    }
    let failed = false
    const updated = await run(
      () => getProfileService().updateCurrentProfile(base, { name: trimmedName, bio: bio.trim() }),
      (failure) => {
        failed = true
        if (failure instanceof ApiError && failure.status === 400) {
          setFieldErrors({ name: ONBOARDING_ERRORS.name })
        } else {
          setError(saveErrorMessage(failure))
        }
      },
    )
    if (updated) {
      setAccount(updated)
      void refreshUserProfile()
    }
    return updated !== undefined && !failed
  }

  const saveStepTwo = async (): Promise<boolean> => {
    const topicsReady = choices.state.status === 'ready'
    const languageChanged = language !== accountLanguage
    const topicsChanged = topicsReady && !sameSet(selectedSlugs, accountSlugs)

    if (languageChanged || topicsChanged) {
      let failed = false
      const updated = await run(
        () =>
          getProfileService().updatePreferences({
            ...(languageChanged ? { preferredLanguage: language } : {}),
            ...(topicsChanged ? { topicSlugs: selectedSlugs } : {}),
          }),
        async (failure) => {
          failed = true
          if (failure instanceof ApiError && failure.status === 400) {
            setError(ONBOARDING_ERRORS.hiddenTopic)
            const fresh = await choices.reload({ fresh: true })
            if (fresh) {
              const slugs = fresh.map((topic) => topic.slug)
              setSelectedSlugs((previous) => previous.filter((slug) => slugs.includes(slug)))
            }
          } else {
            setError(saveErrorMessage(failure))
          }
        },
      )
      if (!updated || failed) return false
      setAccount(updated)
    }

    setPriority(language)
    setStep2Saved(true)
    return true
  }

  const next = () => {
    void (async () => {
      const saved = step === 0 ? await saveStepOne() : await saveStepTwo()
      if (saved) setStep((current) => Math.min(current + 1, ONBOARDING_STEP_COUNT - 1))
    })()
  }

  const skipStep = () => {
    setError(null)
    setFieldErrors({})
    setStep((current) => Math.min(current + 1, ONBOARDING_STEP_COUNT - 1))
  }

  const back = () => {
    setError(null)
    setFieldErrors({})
    setStep((current) => Math.max(current - 1, 0))
  }

  const complete = async (withTheme: boolean): Promise<boolean> => {
    const payload = completionPayload({
      browserLanguage: priority,
      step2Saved,
      theme: withTheme ? theme : undefined,
    })
    let failed = false
    await run(
      () => getProfileService().updatePreferences(payload),
      (failure) => {
        failed = true
        setError(saveErrorMessage(failure))
      },
    )
    return !failed
  }

  const finish = () => {
    void (async () => {
      if (await complete(true)) {
        void refreshUserProfile()
        onDone()
      }
    })()
  }

  const skipAll = () => {
    void (async () => {
      // A failed skip still closes the dialog; it reopens on the next page load.
      const completed = await complete(false)
      if (completed) void refreshUserProfile()
      else console.error('Failed to skip onboarding')
      onDone()
    })()
  }

  return {
    step,
    stepCount: ONBOARDING_STEP_COUNT,
    name,
    bio,
    setName,
    setBio,
    avatarSrc,
    avatarError,
    isUploadingAvatar,
    uploadAvatar,
    topics: choices.state,
    retryTopics,
    selectedSlugs,
    toggleTopic,
    maxTopics: MAX_TOPICS_OF_INTEREST,
    language,
    setLanguage,
    theme,
    setTheme,
    saving,
    error,
    fieldErrors,
    next,
    skipStep,
    back,
    finish,
    skipAll,
  }
}

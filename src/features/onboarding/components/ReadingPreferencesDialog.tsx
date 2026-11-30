/**
 * Reading preferences: topics of interest, language order and theme as one form, for a signed-in
 * reader after onboarding. Opened from the profile header, and exported so E2-FE-06's empty state
 * can open it in place.
 *
 * Saving is one `PATCH /users/me`; the browser's language order and colour mode follow directly
 * (not through `chooseLanguageOrder` / `chooseTheme`, which would send a second request).
 */

import { useState } from 'react'
import {
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  useColorMode,
  useDisclosure,
  useToast,
} from '@chakra-ui/react'

import { Button, Stack, Text } from '../../../design-system'
import { useAuth } from '../../../context/AuthContext'
import { useLanguagePriority } from '../../../context/LanguagePriorityContext'
import { getProfileService } from '../../../core/di/container'
import { ApiError } from '../../../core/services/api.service'
import { MAX_TOPICS_OF_INTEREST } from '../../../core/services/profile.service'
import type { LanguagePriority } from '../../../core/utils/language-priority'
import { space } from '../../../theme/tokens'
import type { AccountTheme } from '../accountSync.logic'
import { ONBOARDING_ERRORS, saveErrorMessage } from '../useOnboardingFlow'
import { useTopicChoices } from '../useTopicChoices'
import ThemeStep from './ThemeStep'
import TopicsAndLanguageStep from './TopicsAndLanguageStep'

const PreferencesForm = ({ onClose }: { onClose: () => void }) => {
  const { user, refreshUserProfile } = useAuth()
  const { setPriority } = useLanguagePriority()
  const { colorMode, setColorMode } = useColorMode()
  const toast = useToast()
  const choices = useTopicChoices()

  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(
    () => user?.topicsOfInterest?.map((topic) => topic.slug) ?? [],
  )
  const [language, setLanguage] = useState<LanguagePriority>(user?.preferredLanguage ?? 'both')
  const [theme, setTheme] = useState<AccountTheme>(
    user?.theme ?? (colorMode === 'dark' ? 'dark' : 'light'),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleTopic = (slug: string) =>
    setSelectedSlugs((previous) => {
      if (previous.includes(slug)) return previous.filter((item) => item !== slug)
      return previous.length >= MAX_TOPICS_OF_INTEREST ? previous : [...previous, slug]
    })

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await getProfileService().updatePreferences({
        preferredLanguage: language,
        theme,
        ...(choices.state.status === 'ready' ? { topicSlugs: selectedSlugs } : {}),
      })
      setPriority(language)
      setColorMode(theme)
      void refreshUserProfile()
      toast({ title: 'Preferences saved', status: 'success', duration: 3000, isClosable: true })
      onClose()
    } catch (failure: unknown) {
      if (failure instanceof ApiError && failure.status === 401) {
        onClose()
      } else if (failure instanceof ApiError && failure.status === 400) {
        setError(ONBOARDING_ERRORS.hiddenTopic)
        const fresh = await choices.reload({ fresh: true })
        if (fresh) {
          const slugs = fresh.map((topic) => topic.slug)
          setSelectedSlugs((previous) => previous.filter((slug) => slugs.includes(slug)))
        }
      } else {
        console.error('Failed to save reading preferences:', failure)
        setError(saveErrorMessage(failure))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <ModalHeader>Reading preferences</ModalHeader>
      <ModalCloseButton />
      <ModalBody>
        <Stack gap={8}>
          <TopicsAndLanguageStep
            idPrefix="reading-preferences"
            topics={choices.state}
            selectedSlugs={selectedSlugs}
            onToggleTopic={toggleTopic}
            maxTopics={MAX_TOPICS_OF_INTEREST}
            onRetryTopics={() => void choices.reload()}
            language={language}
            onLanguageChange={setLanguage}
            isDisabled={saving}
          />
          <ThemeStep
            idPrefix="reading-preferences"
            theme={theme}
            onThemeChange={setTheme}
            isDisabled={saving}
            showLead={false}
          />
          {error ? (
            <Text role="alert" color="status.danger.fg">
              {error}
            </Text>
          ) : null}
        </Stack>
      </ModalBody>
      <ModalFooter gap={space[3]}>
        <Button tone="quiet" onClick={onClose} isDisabled={saving}>
          Cancel
        </Button>
        <Button
          tone="primary"
          onClick={() => void save()}
          isLoading={saving}
          loadingLabel="Saving your preferences"
        >
          Save preferences
        </Button>
      </ModalFooter>
    </>
  )
}

interface ReadingPreferencesDialogProps {
  isOpen: boolean
  onClose: () => void
}

/** The form mounts only while the dialog is open, so it always starts from the account's values. */
export const ReadingPreferencesDialog = ({ isOpen, onClose }: ReadingPreferencesDialogProps) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    size={{ base: 'full', sm: 'lg' }}
    scrollBehavior="inside"
  >
    <ModalOverlay />
    <ModalContent>
      <PreferencesForm onClose={onClose} />
    </ModalContent>
  </Modal>
)

/** Open state and the mounted dialog, for a page that only needs a button to open it. */
export const useReadingPreferencesDialog = () => {
  const { isOpen, onOpen, onClose } = useDisclosure()
  return {
    open: onOpen,
    dialog: <ReadingPreferencesDialog isOpen={isOpen} onClose={onClose} />,
  }
}

export default ReadingPreferencesDialog

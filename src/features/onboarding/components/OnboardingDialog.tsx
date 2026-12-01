/**
 * The three-step onboarding dialog.
 *
 * The shell is Chakra's `Modal`, as in `EditProfileModal`: focus trap, Escape and `aria-modal`
 * come with it. Closing by any route - the close button, Escape, "Skip for now" - is a skip and
 * records it on the account. The overlay does not close it: one stray click must not spend the
 * only time onboarding is offered.
 */

import { useEffect, useRef, type RefObject } from 'react'
import {
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  VisuallyHidden,
} from '@chakra-ui/react'

import { Button, Eyebrow, Heading, Reveal, Stack, Text } from '../../../design-system'
import { space } from '../../../theme/tokens'
import type { OnboardingFlow } from '../useOnboardingFlow'
import ProfileStep from './ProfileStep'
import ThemeStep from './ThemeStep'
import TopicsAndLanguageStep from './TopicsAndLanguageStep'

export const STEP_TITLES = [
  'Welcome to Horizon',
  'What do you like to read?',
  'Pick a look',
] as const

export const stepAnnouncement = (step: number, count: number): string =>
  `Step ${step + 1} of ${count}`

/** The step's content and its buttons, without the modal shell. */
export const OnboardingDialogContent = ({
  flow,
  headingRef,
}: {
  flow: OnboardingFlow
  headingRef: RefObject<HTMLHeadingElement>
}) => {
  const { step, stepCount, saving, error } = flow
  const isLast = step === stepCount - 1

  useEffect(() => {
    headingRef.current?.focus()
  }, [step, headingRef])

  return (
    <>
      <ModalHeader>
        <Eyebrow as="p">{stepAnnouncement(step, stepCount)}</Eyebrow>
        <Heading as="h2" recipe="sectionTitle" ref={headingRef} tabIndex={-1} outline="none">
          {STEP_TITLES[step]}
        </Heading>
        {/* Mounted for the whole dialog, so the change of step is announced once. */}
        <VisuallyHidden role="status" aria-live="polite">
          {stepAnnouncement(step, stepCount)}
        </VisuallyHidden>
      </ModalHeader>
      <ModalCloseButton aria-label="Skip onboarding" isDisabled={saving} />
      <ModalBody>
        <Reveal key={step} trigger="mount">
          {step === 0 ? (
            <ProfileStep
              name={flow.name}
              bio={flow.bio}
              setName={flow.setName}
              setBio={flow.setBio}
              avatarSrc={flow.avatarSrc}
              avatarError={flow.avatarError}
              isUploadingAvatar={flow.isUploadingAvatar}
              uploadAvatar={flow.uploadAvatar}
              fieldErrors={flow.fieldErrors}
              saving={saving}
              onSubmit={flow.next}
            />
          ) : null}
          {step === 1 ? (
            <TopicsAndLanguageStep
              topics={flow.topics}
              selectedSlugs={flow.selectedSlugs}
              onToggleTopic={flow.toggleTopic}
              maxTopics={flow.maxTopics}
              onRetryTopics={flow.retryTopics}
              language={flow.language}
              onLanguageChange={flow.setLanguage}
              isDisabled={saving}
            />
          ) : null}
          {step === 2 ? (
            <ThemeStep theme={flow.theme} onThemeChange={flow.setTheme} isDisabled={saving} />
          ) : null}
        </Reveal>
        {error ? (
          <Stack gap={2} mt={space[4]}>
            <Text role="alert" color="status.danger.fg">
              {error}
            </Text>
          </Stack>
        ) : null}
      </ModalBody>
      <ModalFooter gap={space[3]} flexWrap="wrap" justifyContent="space-between">
        <Button tone="quiet" onClick={flow.skipAll} isDisabled={saving}>
          Skip for now
        </Button>
        <Stack direction="row" gap={3} flexWrap="wrap">
          {step > 0 ? (
            <Button tone="quiet" onClick={flow.back} isDisabled={saving}>
              Back
            </Button>
          ) : null}
          {!isLast ? (
            <Button tone="secondary" onClick={flow.skipStep} isDisabled={saving}>
              Skip this step
            </Button>
          ) : null}
          {isLast ? (
            <Button
              tone="primary"
              onClick={flow.finish}
              isLoading={saving}
              loadingLabel="Finishing setup"
            >
              Finish
            </Button>
          ) : (
            <Button
              tone="primary"
              onClick={flow.next}
              isLoading={saving}
              loadingLabel="Saving this step"
            >
              Continue
            </Button>
          )}
        </Stack>
      </ModalFooter>
    </>
  )
}

interface OnboardingDialogProps {
  isOpen: boolean
  flow: OnboardingFlow
}

const OnboardingDialog = ({ isOpen, flow }: OnboardingDialogProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null)

  return (
    <Modal
      isOpen={isOpen}
      onClose={flow.skipAll}
      initialFocusRef={headingRef}
      closeOnEsc={!flow.saving}
      size={{ base: 'full', sm: 'lg' }}
      closeOnOverlayClick={false}
      scrollBehavior="inside"
    >
      <ModalOverlay />
      <ModalContent>
        <OnboardingDialogContent flow={flow} headingRef={headingRef} />
      </ModalContent>
    </Modal>
  )
}

export default OnboardingDialog

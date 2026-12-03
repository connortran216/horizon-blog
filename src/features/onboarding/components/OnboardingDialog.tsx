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
  Box,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  VisuallyHidden,
} from '@chakra-ui/react'
import { FiCheck, FiChevronLeft, FiChevronRight } from 'react-icons/fi'

import { Button, Heading, IconButton, Reveal, Stack, Text } from '../../../design-system'
import { componentTokens, radii, space } from '../../../theme/tokens'
import type { OnboardingFlow } from '../useOnboardingFlow'
import ProfileStep from './ProfileStep'
import ThemeStep from './ThemeStep'
import TopicsAndLanguageStep from './TopicsAndLanguageStep'

export const STEP_TITLES = [
  'Welcome to Horizon',
  'What do you like to read?',
  'Pick a look',
] as const

/** The chevrons are the whole control, so they are drawn at twice the inline icon size. */
const PAGER_ICON_SIZE = space[8]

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
        <Heading as="h2" recipe="sectionTitle" ref={headingRef} tabIndex={-1} outline="none">
          {STEP_TITLES[step]}
        </Heading>
        {/* Mounted for the whole dialog, so the change of step is announced once. The footer
            marks show the same place to the eye. */}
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
      {/*
       * The footer is a pager, not a button row: a bare chevron back, a bare chevron forward, and
       * the place in the sequence between them. The chevrons have no box; they are drawn large
       * inside a 48px target, and the forward one carries the action colour. Leaving the whole flow is the small text under the
       * marks - present, and the quietest thing in the dialog.
       */}
      <ModalFooter gap={space[4]} justifyContent="space-between" alignItems="center">
        {step > 0 ? (
          <IconButton
            label="Back"
            icon={<FiChevronLeft size={PAGER_ICON_SIZE} />}
            tone="link"
            size="lg"
            color="text.muted"
            _hover={{ color: 'text.primary' }}
            onClick={flow.back}
            isDisabled={saving}
          />
        ) : (
          <Box aria-hidden="true" boxSize={space[12]} />
        )}
        <Stack gap={1} align="center">
          <Stack direction="row" gap={2} aria-hidden="true">
            {STEP_TITLES.map((title, index) => (
              <Box
                key={title}
                data-step-mark={index === step ? 'current' : 'other'}
                h={space[2]}
                w={index === step ? space[6] : space[2]}
                borderRadius={radii.tag}
                bg={index === step ? componentTokens.control.solidBg : 'border.control'}
              />
            ))}
          </Stack>
          <Button
            tone="link"
            size="sm"
            color="text.muted"
            onClick={flow.skipAll}
            isDisabled={saving}
          >
            Skip for now
          </Button>
        </Stack>
        <IconButton
          label={isLast ? 'Finish' : 'Continue'}
          icon={
            isLast ? <FiCheck size={PAGER_ICON_SIZE} /> : <FiChevronRight size={PAGER_ICON_SIZE} />
          }
          tone="link"
          size="lg"
          onClick={isLast ? flow.finish : flow.next}
          isLoading={saving}
        />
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

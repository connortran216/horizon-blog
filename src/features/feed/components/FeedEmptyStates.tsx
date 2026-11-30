/**
 * What a personal list says when it has nothing to show, or when it is only the latest list.
 *
 * The For you notice keeps its status region mounted whether or not it has text, so the sentence is
 * announced when it arrives. The Choose topics button sits outside that region: it is an action,
 * not an announcement. Following has two different empties - the reader follows nobody, or the
 * writers they follow have nothing new - and both point at `/blog`, because there is no author
 * directory yet.
 */

import { ActionLink, EmptyState, Stack, Text, Button } from '../../../design-system'
import { useReadingPreferencesDialog } from '../../onboarding/components/ReadingPreferencesDialog'
import type { FeedEmptyKind } from '../feedQuery.logic'

export const CHOOSE_TOPICS_COPY =
  'Choose topics you like and For you puts them first. Until then, this is the latest writing.'

interface ChooseTopicsNoticeProps {
  /** The answer said `personalized: false`. */
  visible: boolean
  /** Called after the preferences were saved: the list asks again. */
  onSaved: () => void
}

export const ChooseTopicsNotice = ({ visible, onSaved }: ChooseTopicsNoticeProps) => {
  const preferences = useReadingPreferencesDialog({ onSaved })

  return (
    <Stack gap={3} align="start" mb={visible ? 6 : 0}>
      <Text as="p" recipe="metadata" role="status">
        {visible ? CHOOSE_TOPICS_COPY : ''}
      </Text>
      {visible ? (
        <Button tone="secondary" onClick={preferences.open}>
          Choose topics
        </Button>
      ) : null}
      {preferences.dialog}
    </Stack>
  )
}

interface FeedEmptyStateProps {
  kind: Extract<FeedEmptyKind, 'no-follows' | 'following-empty'>
}

export const FeedEmptyState = ({ kind }: FeedEmptyStateProps) => (
  <EmptyState
    subject={
      kind === 'no-follows' ? 'blogs from writers you follow' : 'new blogs from writers you follow'
    }
    nextAction={
      kind === 'no-follows'
        ? 'Follow writers you like and their new blogs appear here.'
        : "The writers you follow haven't published anything yet."
    }
    align="start"
  >
    <ActionLink
      standalone
      to="/blog"
      underline="hover"
      color="action.primary"
      fontWeight="semibold"
    >
      Browse blogs
    </ActionLink>
  </EmptyState>
)

/** The session ended while a personal list was open: say so and return to this place after sign-in. */
export const FeedSignInPrompt = ({ from }: { from: string }) => (
  <Stack gap={3} align="start">
    <Text as="p" recipe="prose" role="status">
      Sign in again to see this list.
    </Text>
    <ActionLink
      standalone
      to="/login"
      state={{ from }}
      underline="hover"
      color="action.primary"
      fontWeight="semibold"
    >
      Sign in
    </ActionLink>
  </Stack>
)

/**
 * The AI suggestions section of the publish page: an opt-in request for tags and a description,
 * then one-by-one changes the writer chooses.
 *
 * Composed from `Surface`, `Heading`, `Text`, `Button`, `Chip` and `Stack`, with `Reveal`,
 * `Stagger` and `StateHandoff` under the motion policy. What the panel must keep honest:
 *
 * - The data note sits in plain text next to the button and is the button's `aria-describedby`,
 *   so it is read before the action it describes, and nothing is sent until the click.
 * - Everything the model wrote is rendered as text. Tag names and the description are React text
 *   nodes (never markup), and a tag's "New" marker is a word, not a colour.
 * - 503 means the feature is switched off: one plain line replaces the button, with no alert,
 *   no retry and no toast. It is the default state until the owner enables the feature.
 * - Add turns into Undo on the same button element, so keyboard focus is not lost to the
 *   swap. Status changes go to a polite region that is mounted before anything is said, and
 *   focus moves to the "Suggestions ready" heading once per answer.
 */

import { useEffect, useRef, type RefObject } from 'react'
import { Box } from '@chakra-ui/react'

import {
  Button,
  Chip,
  Heading,
  Reveal,
  RetryAction,
  Stack,
  Stagger,
  StateHandoff,
  Surface,
  Text,
} from '../../../../design-system'
import type { PublicPostRecord } from '../../../../core/types/blog.types'
import { RELOAD_NOTICE, UNAVAILABLE_TEXT } from '../suggestions.logic'
import { useSuggestions, type ApplyToPost, type PublishGuard } from '../useSuggestions'

type Model = ReturnType<typeof useSuggestions>

export interface AiSuggestionsPanelViewProps {
  model: Model
  /** Receives focus when an answer arrives. */
  headingRef?: RefObject<HTMLHeadingElement>
  /** Receives focus when the section collapses to the unavailable line. */
  titleRef?: RefObject<HTMLHeadingElement>
  /** The page is publishing or scheduling: accepts are refused. */
  isSubmitting?: boolean
}

const NOTE_ID = 'ai-suggestions-note'

const DATA_NOTE =
  "Uses an AI service. When you click, this draft's title, its tags and up to 4,000 characters of its text are sent to OpenRouter to generate suggestions. Nothing changes until you add one."

const TagRow = ({
  name,
  isNew,
  model,
  locked,
}: {
  name: string
  isNew: boolean
  model: Model
  locked: boolean
}) => {
  const added = model.addedTags.includes(name)
  const busy = model.savingKey === `tag:${name}`

  return (
    <Box as="li" display="flex" flexWrap="wrap" alignItems="center" gap={3}>
      <Chip>
        <bdi>{name}</bdi>
      </Chip>
      {isNew ? (
        <Text as="span" recipe="metadata">
          New
        </Text>
      ) : null}
      <StateHandoff stateKey={added ? 'added' : 'idle'}>
        <Stack direction="row" gap={2} align="center">
          {added ? (
            <Text as="span" recipe="metadata">
              Added
            </Text>
          ) : null}
          <Button
            tone={added ? 'quiet' : 'secondary'}
            size="sm"
            isLoading={busy}
            loadingLabel={added ? 'Removing the tag' : 'Adding the tag'}
            {...((model.savingKey !== null && !busy) || locked ? { 'aria-disabled': true } : {})}
            aria-label={added ? `Undo adding tag ${name}` : `Add tag ${name}`}
            onClick={() => {
              if (locked) return
              if (added) model.undoTag(name)
              else model.addTag(name)
            }}
          >
            {added ? 'Undo' : 'Add'}
          </Button>
        </Stack>
      </StateHandoff>
    </Box>
  )
}

const TagGroup = ({
  label,
  names,
  isNew,
  model,
  locked,
}: {
  label: string
  names: string[]
  isNew: boolean
  model: Model
  locked: boolean
}) => (
  <Stack as="section" gap={2} aria-label={label}>
    <Heading recipe="cardTitle" as="h4">
      {label}
    </Heading>
    <Stack as="ul" gap={2} listStyleType="none" margin={0} padding={0}>
      {names.map((name) => (
        <TagRow key={name} name={name} isNew={isNew} model={model} locked={locked} />
      ))}
    </Stack>
  </Stack>
)

export const AiSuggestionsPanelView = ({
  model,
  headingRef,
  titleRef,
  isSubmitting = false,
}: AiSuggestionsPanelViewProps) => {
  const loading = model.phase === 'loading'
  // A refused click must not be a dead one: say so with aria-disabled, and ignore it.
  const locked = isSubmitting || loading || model.acceptsWaiting
  const saving = model.savingKey !== null
  const nothing = model.existing.length === 0 && model.fresh.length === 0 && !model.description
  const retryable =
    model.error?.kind === 'retry' ||
    model.error?.kind === 'offline' ||
    model.error?.kind === 'timeout'
  const descriptionBusy = model.savingKey === 'description'

  return (
    <Surface as="section" depth="flat" aria-label="AI suggestions">
      <Stack gap={4}>
        <Heading recipe="sectionTitle" as="h2" tabIndex={-1} ref={titleRef}>
          Suggestions
        </Heading>

        {model.unavailable ? (
          <Text recipe="body">{UNAVAILABLE_TEXT}</Text>
        ) : (
          <>
            <Text recipe="body">Get tag and description ideas for this draft.</Text>
            <Text recipe="metadata" id={NOTE_ID}>
              {DATA_NOTE}
            </Text>
            <Stack direction="row" gap={3} align="center" wrap="wrap">
              <Button
                tone="secondary"
                aria-describedby={NOTE_ID}
                isLoading={loading}
                loadingLabel="Asking for suggestions"
                {...(model.waiting || saving || isSubmitting ? { 'aria-disabled': true } : {})}
                onClick={() => {
                  if (isSubmitting) return
                  model.ask()
                }}
              >
                {model.hasResults ? 'Suggest again' : 'Suggest tags and a description'}
              </Button>
              {retryable ? (
                <RetryAction
                  failedAction="get suggestions"
                  label="Try again"
                  isDisabled={saving}
                  onRetry={model.ask}
                />
              ) : null}
            </Stack>

            {model.error ? <Text recipe="metadata">{model.error.message}</Text> : null}

            {model.hasResults ? (
              <Reveal trigger="mount">
                <Stack gap={4}>
                  <Heading recipe="cardTitle" as="h3" tabIndex={-1} ref={headingRef}>
                    Suggestions ready
                  </Heading>
                  <Stack gap={4}>
                    <Stagger trigger="mount">
                      {model.existing.length > 0 ? (
                        <TagGroup
                          key="existing"
                          label="Tags already on Horizon"
                          names={model.existing}
                          isNew={false}
                          model={model}
                          locked={locked}
                        />
                      ) : null}
                      {model.fresh.length > 0 ? (
                        <TagGroup
                          key="fresh"
                          label="New tags"
                          names={model.fresh}
                          isNew
                          model={model}
                          locked={locked}
                        />
                      ) : null}
                      {model.description ? (
                        <Stack
                          key="description"
                          as="section"
                          gap={2}
                          aria-label="Suggested description"
                        >
                          <Heading recipe="cardTitle" as="h4">
                            Suggested description
                          </Heading>
                          <Text recipe="body">{model.description}</Text>
                          <StateHandoff stateKey={model.descriptionAdded ? 'added' : 'idle'}>
                            <Stack direction="row" gap={2} align="center" wrap="wrap">
                              {model.descriptionAdded ? (
                                <Text as="span" recipe="metadata">
                                  Added as the first paragraph
                                </Text>
                              ) : null}
                              <Button
                                tone={model.descriptionAdded ? 'quiet' : 'secondary'}
                                size="sm"
                                isLoading={descriptionBusy}
                                loadingLabel={
                                  model.descriptionAdded
                                    ? 'Removing the description'
                                    : 'Adding the description'
                                }
                                {...((saving && !descriptionBusy) || locked
                                  ? { 'aria-disabled': true }
                                  : {})}
                                aria-label={
                                  model.descriptionAdded
                                    ? 'Undo adding the description'
                                    : 'Add the description as the first paragraph'
                                }
                                onClick={() => {
                                  if (locked) return
                                  if (model.descriptionAdded) model.undoDescription()
                                  else model.addDescription()
                                }}
                              >
                                {model.descriptionAdded ? 'Undo' : 'Add as first paragraph'}
                              </Button>
                            </Stack>
                          </StateHandoff>
                        </Stack>
                      ) : null}
                    </Stagger>
                    {nothing ? <Text recipe="body">No suggestions this time.</Text> : null}
                  </Stack>
                </Stack>
              </Reveal>
            ) : null}

            {model.saveError ? <Text recipe="metadata">{model.saveError}</Text> : null}
            {model.staleNotice ? <Text recipe="metadata">{RELOAD_NOTICE}</Text> : null}
          </>
        )}

        <Text recipe="metadata" role="status" aria-live="polite">
          {model.status}
        </Text>
      </Stack>
    </Surface>
  )
}

interface AiSuggestionsPanelProps {
  post: PublicPostRecord
  guard?: PublishGuard
  /** The page is publishing or scheduling: accepts are refused. */
  isSubmitting?: boolean
  onSavingChange?: (saving: boolean) => void
  onSaved: ApplyToPost
  onPostMissing: () => void
}

const AiSuggestionsPanel = (props: AiSuggestionsPanelProps) => {
  const model = useSuggestions(props)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (model.answers > 0) headingRef.current?.focus()
  }, [model.answers])

  // The button that was pressed is gone; keep focus inside the section.
  useEffect(() => {
    if (model.unavailable) titleRef.current?.focus()
  }, [model.unavailable])

  return (
    <AiSuggestionsPanelView
      model={model}
      headingRef={headingRef}
      titleRef={titleRef}
      isSubmitting={props.isSubmitting}
    />
  )
}

export default AiSuggestionsPanel

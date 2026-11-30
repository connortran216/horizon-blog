/**
 * Topics of interest and language order. One form shared by onboarding step 2 and the profile's
 * Reading preferences dialog.
 */

import { RadioGroup } from '@chakra-ui/react'

import {
  Checkbox,
  ErrorState,
  Field,
  Radio,
  RetryAction,
  Skeleton,
  Stack,
  Text,
} from '../../../design-system'
import {
  LANGUAGE_PRIORITY_OPTIONS,
  languageOptionLabel,
  parseLanguagePriority,
  type LanguagePriority,
} from '../../../core/utils/language-priority'
import type { TopicChoicesState } from '../useTopicChoices'

export interface TopicsAndLanguageStepProps {
  topics: TopicChoicesState
  selectedSlugs: string[]
  onToggleTopic: (slug: string) => void
  maxTopics: number
  onRetryTopics: () => void
  language: LanguagePriority
  onLanguageChange: (value: LanguagePriority) => void
  isDisabled?: boolean
  /** Prefix for the radio group's name, so two groups on a page do not share one. */
  idPrefix?: string
}

const TopicsAndLanguageStep = ({
  topics,
  selectedSlugs,
  onToggleTopic,
  maxTopics,
  onRetryTopics,
  language,
  onLanguageChange,
  isDisabled = false,
  idPrefix = 'onboarding',
}: TopicsAndLanguageStepProps) => {
  const atCap = selectedSlugs.length >= maxTopics

  return (
    <Stack gap={6}>
      <Text>Choose topics and For you puts them first. Nothing is hidden.</Text>

      {topics.status === 'loading' && topics.topics.length === 0 ? (
        <Skeleton shape={{ shape: 'text', textStyle: 'body', lines: 4 }} label="Loading topics" />
      ) : topics.status === 'error' && topics.topics.length === 0 ? (
        <ErrorState failedAction="load topics" detail="Topics couldn't load.">
          <RetryAction failedAction="load topics" label="Try again" onRetry={onRetryTopics} />
        </ErrorState>
      ) : (
        <Stack gap={3}>
          {topics.status === 'error' ? (
            <RetryAction failedAction="load topics" label="Try again" onRetry={onRetryTopics} />
          ) : null}
          <Field
            control="group"
            label="Topics"
            hint={`Up to ${maxTopics}.`}
            isDisabled={isDisabled}
          >
            <Stack gap={1}>
              {topics.topics.map((topic) => {
                const checked = selectedSlugs.includes(topic.slug)
                return (
                  <Checkbox
                    key={topic.slug}
                    isChecked={checked}
                    isDisabled={isDisabled || (atCap && !checked)}
                    onChange={() => onToggleTopic(topic.slug)}
                  >
                    {topic.name}
                  </Checkbox>
                )
              })}
            </Stack>
          </Field>
        </Stack>
      )}

      <Field control="group" label="Language order" isDisabled={isDisabled}>
        <RadioGroup
          name={`${idPrefix}-language-order`}
          value={language}
          onChange={(value) => onLanguageChange(parseLanguagePriority(value))}
        >
          <Stack gap={1}>
            {LANGUAGE_PRIORITY_OPTIONS.map((option) => (
              <Radio key={option} value={option}>
                {languageOptionLabel(option)}
              </Radio>
            ))}
          </Stack>
        </RadioGroup>
      </Field>
    </Stack>
  )
}

export default TopicsAndLanguageStep

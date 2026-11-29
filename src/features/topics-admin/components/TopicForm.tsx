/**
 * The add and edit form for a topic, one component for both modes.
 *
 * It owns the typed values and the client-side errors, and nothing else: the
 * caller owns the request. `onSubmit` resolves to whether the server accepted
 * it. On `false` the values stay exactly as typed and the server's reason
 * arrives as `serverError`; on `true` a create form clears itself, and an edit
 * form is closed by its caller. In edit mode the address is text, never an
 * input, and the form cannot submit until a name or description has changed.
 */

import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { Box, Flex } from '@chakra-ui/react'

import { componentTokens } from '../../../theme/tokens'

import { Button, Field, Heading, Input, Stack, Text, Textarea } from '../../../design-system'
import {
  TOPIC_GONE_MESSAGE,
  changedFields,
  topicAddress,
  validateTopicDraft,
  type TopicDraft,
  type TopicErrorCopy,
  type TopicFieldErrors,
  type TopicFormField,
} from '../topics-admin.logic'
import type { AdminTopic } from '../topics-admin.types'

export interface TopicFormProps {
  mode: 'create' | 'edit'
  /** The topic being edited. Required in edit mode. */
  topic?: AdminTopic
  isSaving: boolean
  serverError: TopicErrorCopy | null
  onSubmit: (draft: TopicDraft) => Promise<boolean>
  onCancel?: () => void
  /** Offered beside a "this topic no longer exists" error. */
  onReload?: () => void
  headingRef?: Ref<HTMLHeadingElement>
}

/**
 * `Field` hands its control `aria-invalid`, but Chakra's input drops that
 * attribute unless it is also given `isInvalid`, which the design system's
 * `Input` and `Textarea` do not type. Without it a screen reader hears the
 * linked error but not that the field is invalid. Defect in the design-system
 * Input/Textarea (they should forward `isInvalid` from the Field); drop this
 * helper once that is fixed at source.
 */
const invalidProps = (error: string | undefined): Record<string, unknown> =>
  error === undefined ? {} : { isInvalid: true }

const FIELD_ORDER: TopicFormField[] = ['name', 'slug', 'description']

const TopicForm = ({
  mode,
  topic,
  isSaving,
  serverError,
  onSubmit,
  onCancel,
  onReload,
  headingRef,
}: TopicFormProps) => {
  const isEdit = mode === 'edit'
  const [name, setName] = useState(isEdit && topic ? topic.name : '')
  const [description, setDescription] = useState(isEdit && topic ? topic.description : '')
  const [slug, setSlug] = useState('')
  const [clientErrors, setClientErrors] = useState<TopicFieldErrors>({})
  const nameRef = useRef<HTMLInputElement>(null)
  const slugRef = useRef<HTMLInputElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const refs = { name: nameRef, slug: slugRef, description: descriptionRef }

  // A server refusal moves focus to the field it is about.
  useEffect(() => {
    if (serverError && serverError.field !== 'form') {
      refs[serverError.field].current?.focus()
    }
  }, [serverError])

  const serverFieldErrors: TopicFieldErrors =
    serverError && serverError.field !== 'form' ? { [serverError.field]: serverError.message } : {}
  const errors: TopicFieldErrors = { ...serverFieldErrors, ...clientErrors }
  const formError = serverError?.field === 'form' ? serverError.message : null

  const unchanged =
    isEdit && topic !== undefined ? changedFields(topic, { name, description }) === null : false

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (isSaving || unchanged) return

    const result = validateTopicDraft({ name, description, slug })
    setClientErrors(result.errors)
    if (!result.valid) {
      const first = FIELD_ORDER.find((key) => result.errors[key] !== undefined)
      if (first) refs[first].current?.focus()
      return
    }

    const accepted = await onSubmit(result.values)
    if (accepted && !isEdit) {
      setName('')
      setDescription('')
      setSlug('')
    }
  }

  const clear = (key: TopicFormField) =>
    setClientErrors((current) => ({ ...current, [key]: undefined }))

  return (
    <Box as="form" noValidate onSubmit={(event: FormEvent) => void handleSubmit(event)}>
      <Stack gap={4} maxW="2xl">
        <Heading as="h2" recipe="sectionTitle" ref={headingRef} tabIndex={isEdit ? -1 : undefined}>
          {isEdit && topic ? `Edit ${topic.name}` : 'Add a topic'}
        </Heading>

        {isEdit && topic ? (
          <>
            <Text recipe="body">{`Address: ${topicAddress(topic.slug)} (can't be changed)`}</Text>
            <Text recipe="metadata">
              Changes apply to blogs published from now on. Blogs keep the topic they already have.
            </Text>
          </>
        ) : null}

        <Field label="Name" hint="Up to 64 characters." error={errors.name} isRequired>
          <Input
            ref={nameRef}
            {...invalidProps(errors.name)}
            value={name}
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value)
              clear('name')
            }}
          />
        </Field>

        {isEdit ? null : (
          <Field
            label="Address"
            hint="Optional. Lowercase letters, digits and hyphens. Leave it empty to make one from the name. The address can't be changed later."
            error={errors.slug}
          >
            <Flex align="center" gap={2}>
              <Text recipe="body" as="span" aria-hidden="true">
                /topics/
              </Text>
              <Input
                ref={slugRef}
                {...invalidProps(errors.slug)}
                value={slug}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => {
                  setSlug(event.target.value)
                  clear('slug')
                }}
              />
            </Flex>
          </Field>
        )}

        <Field
          label="Description"
          hint="Used to decide which blogs belong here. Up to 2,000 characters."
          error={errors.description}
          isRequired
        >
          <Textarea
            ref={descriptionRef}
            {...invalidProps(errors.description)}
            value={description}
            rows={4}
            onChange={(event) => {
              setDescription(event.target.value)
              clear('description')
            }}
          />
        </Field>

        {formError === null ? null : (
          <Text recipe="metadata" role="alert" color={componentTokens.field.invalidText}>
            {formError}
          </Text>
        )}

        <Flex gap={3} flexWrap="wrap">
          <Button
            type="submit"
            isLoading={isSaving}
            isDisabled={unchanged}
            loadingLabel={isEdit ? 'Saving topic' : 'Adding topic'}
          >
            {isEdit
              ? isSaving
                ? 'Saving...'
                : 'Save changes'
              : isSaving
                ? 'Adding...'
                : 'Add topic'}
          </Button>
          {isEdit && onCancel ? (
            <Button tone="secondary" onClick={onCancel} isDisabled={isSaving}>
              Cancel
            </Button>
          ) : null}
          {isEdit && onReload && formError === TOPIC_GONE_MESSAGE ? (
            <Button tone="secondary" onClick={onReload}>
              Reload topics
            </Button>
          ) : null}
        </Flex>
      </Stack>
    </Box>
  )
}

export default TopicForm

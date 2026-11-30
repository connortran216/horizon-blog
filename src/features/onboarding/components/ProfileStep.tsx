/** Onboarding step 1: name, bio and avatar. */

import { useEffect, useRef, type FormEvent } from 'react'

import { AvatarEditor, Field, Input, Stack, Text, Textarea } from '../../../design-system'
import { ALLOWED_AVATAR_MIME_TYPES } from '../../../core/types/profile.types'
import { MAX_BIO_LENGTH, type OnboardingFlow } from '../useOnboardingFlow'

type ProfileStepProps = Pick<
  OnboardingFlow,
  | 'name'
  | 'bio'
  | 'setName'
  | 'setBio'
  | 'avatarSrc'
  | 'avatarError'
  | 'isUploadingAvatar'
  | 'uploadAvatar'
  | 'fieldErrors'
  | 'saving'
> & { onSubmit: () => void }

const ProfileStep = ({
  name,
  bio,
  setName,
  setBio,
  avatarSrc,
  avatarError,
  isUploadingAvatar,
  uploadAvatar,
  fieldErrors,
  saving,
  onSubmit,
}: ProfileStepProps) => {
  const nameRef = useRef<HTMLInputElement>(null)
  const bioRef = useRef<HTMLTextAreaElement>(null)

  // A rejected step puts the reader on the first field to fix.
  useEffect(() => {
    if (fieldErrors.name) nameRef.current?.focus()
    else if (fieldErrors.bio) bioRef.current?.focus()
  }, [fieldErrors.name, fieldErrors.bio])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap={6}>
        <Text>This is how readers will see you. You can change it any time.</Text>
        <AvatarEditor
          name={name || 'You'}
          src={avatarSrc ?? null}
          caption="Profile image"
          acceptedTypes={ALLOWED_AVATAR_MIME_TYPES}
          isUploading={isUploadingAvatar}
          uploadError={avatarError}
          isDisabled={saving}
          onSelectFile={uploadAvatar}
        />
        <Field
          label="Name"
          hint="At least 3 characters."
          error={fieldErrors.name}
          isRequired
          isDisabled={saving}
        >
          <Input
            ref={nameRef}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
          />
        </Field>
        <Field
          label="Bio"
          hint={`A sentence or two, up to ${MAX_BIO_LENGTH} characters.`}
          error={fieldErrors.bio}
          isDisabled={saving}
        >
          <Textarea
            ref={bioRef}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            rows={4}
          />
        </Field>
        {/* Lets Enter in the name field submit the step. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </Stack>
    </form>
  )
}

export default ProfileStep

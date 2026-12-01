/**
 * The cover field on the publish page: the post's own images as thumbnails, plus "First image
 * (default)". A choice is saved at once (see `useCoverPicker`), so the landing-page preview beside
 * it changes with it.
 *
 * Composed from `Field` + `Radio` (a real radio set: arrow keys move between options), `ResponsiveImage`
 * with `MediaPlaceholder` for a thumbnail that failed, `Text`, and `StateHandoff` over the set,
 * keyed by the choice, under the motion policy. The thumbnails are decorative (`alt=""`): every option carries a
 * visible text label, so no image is the only name of a control. Status goes to a polite region
 * that is mounted before anything is said, outside `Field`'s error channel, because a failed
 * save restores the choice rather than making the control invalid.
 */

import { Box, RadioGroup } from '@chakra-ui/react'

import {
  Field,
  MediaPlaceholder,
  Radio,
  ResponsiveImage,
  StateHandoff,
  Text,
} from '../../../design-system'
import { postCoverFrom } from '../../blog/postSummary.presentation'
import type { CoverCandidate, CoverFailure } from '../coverPicker.logic'
import { useCoverPicker, type CoverStatus, type CoverThumbsStatus } from '../useCoverPicker'
import type { ResolvedMediaSource } from '../../media/media.api'

const DEFAULT_VALUE = ''

export interface CoverPickerViewProps {
  candidates: readonly CoverCandidate[]
  /** The chosen media id, or `null` for "First image (default)". */
  value: number | null
  thumbs: { status: CoverThumbsStatus; sources: Record<string, ResolvedMediaSource> } | null
  hasExternal: boolean
  saving: boolean
  blocked: boolean
  status: CoverStatus
  failure?: CoverFailure
  onChoose: (mediaId: number | null) => void
}

export const coverStatusText = (status: CoverStatus, failure?: CoverFailure): string => {
  if (status === 'saving') return 'Saving the cover'
  if (status === 'saved') return 'Cover saved.'
  if (status === 'error') return failure?.message ?? 'Cover could not be saved.'

  return ''
}

const optionLabel = (candidate: CoverCandidate): string =>
  candidate.stale ? 'Current cover' : `Image ${candidate.index}`

const Thumbnail = ({
  source,
  loading,
}: {
  source: ResolvedMediaSource | undefined
  loading: boolean
}) => {
  const cover = postCoverFrom(source, 'cover option')
  if (!cover) {
    return (
      <MediaPlaceholder
        variant={loading ? 'loading' : 'absent'}
        task="the image"
        aspectRatio="16 / 9"
        width="100%"
      />
    )
  }

  return (
    <ResponsiveImage
      aspectRatio="16 / 9"
      src={cover.src}
      sources={cover.sources}
      sizes="(min-width: 62em) 120px, (min-width: 30em) 160px, 45vw"
      decorative
      maxAttempts={0}
      task="the image"
      radius="control"
    />
  )
}

export const CoverPickerView = ({
  candidates,
  value,
  thumbs,
  hasExternal,
  saving,
  blocked,
  status,
  failure,
  onChoose,
}: CoverPickerViewProps) => {
  const text = coverStatusText(status, failure)
  const statusRegion = (
    <Text recipe="metadata" role="status" aria-live="polite">
      {text}
    </Text>
  )
  const externalNote = hasExternal ? (
    <Text recipe="metadata">Images linked from other sites can&apos;t be the cover.</Text>
  ) : null

  if (candidates.length === 0 && value === null) {
    return (
      <Box display="flex" flexDirection="column" gap={2}>
        <Text recipe="metadata">Add an image to the post to choose a cover.</Text>
        {externalNote}
        {statusRegion}
      </Box>
    )
  }

  const chosen = value === null ? DEFAULT_VALUE : String(value)
  const loading = thumbs === null || thumbs.status === 'loading'
  const options: Array<{ value: string; label: string; candidate?: CoverCandidate }> = [
    { value: DEFAULT_VALUE, label: 'First image (default)' },
    ...candidates.map((candidate) => ({
      value: String(candidate.mediaId),
      label: optionLabel(candidate),
      candidate,
    })),
  ]

  return (
    <Box display="flex" flexDirection="column" gap={2}>
      <Field
        label="Cover image"
        control="group"
        hint="Shown on cards and when the post is shared. The reading page still opens with your first image."
        isDisabled={saving || blocked}
      >
        {/*
         * The handoff trace sits over the whole set and is keyed by the choice, not wrapped
         * around the chosen option: wrapping the option would remount the radio that just
         * took focus from the arrow key.
         */}
        <StateHandoff stateKey={`cover-${chosen || 'default'}`}>
          <RadioGroup
            aria-label="Cover image"
            value={chosen}
            onChange={(next) => onChoose(next === DEFAULT_VALUE ? null : Number(next))}
          >
            <Box
              as="ul"
              listStyleType="none"
              margin={0}
              padding={0}
              display="grid"
              gap={3}
              gridTemplateColumns={{
                base: 'repeat(2, minmax(0, 1fr))',
                sm: 'repeat(3, minmax(0, 1fr))',
                lg: 'repeat(4, minmax(0, 1fr))',
              }}
            >
              {options.map((option) => {
                const body = (
                  <Radio value={option.value} alignItems="flex-start" isFocusable>
                    <Box as="span" display="flex" flexDirection="column" gap={1} minW="0">
                      {option.candidate ? (
                        <Thumbnail
                          source={thumbs?.sources[String(option.candidate.mediaId)]}
                          loading={loading && !option.candidate.stale}
                        />
                      ) : null}
                      <Box as="span" textStyle="body">
                        {option.label}
                      </Box>
                      {option.candidate?.caption ? (
                        <Box as="span" textStyle="meta" overflowWrap="anywhere">
                          {option.candidate.caption}
                        </Box>
                      ) : null}
                      {option.candidate?.stale ? (
                        <Box as="span" textStyle="meta">
                          No longer in the post
                        </Box>
                      ) : null}
                    </Box>
                  </Radio>
                )

                return (
                  <Box as="li" key={option.value} minW="0">
                    {body}
                  </Box>
                )
              })}
            </Box>
          </RadioGroup>
        </StateHandoff>
      </Field>
      {externalNote}
      {statusRegion}
    </Box>
  )
}

interface CoverPickerProps {
  postId: number
  markdown: string
  coverMediaId: number | null
  onSaved: (coverMediaId: number | null) => void
  onPostMissing: () => void
}

const CoverPicker = (props: CoverPickerProps) => {
  const picker = useCoverPicker(props)

  return (
    <CoverPickerView
      candidates={picker.candidates}
      value={picker.value}
      thumbs={picker.thumbs}
      hasExternal={picker.hasExternal}
      saving={picker.saving}
      blocked={picker.blocked}
      status={picker.status}
      failure={picker.failure}
      onChoose={picker.choose}
    />
  )
}

export default CoverPicker

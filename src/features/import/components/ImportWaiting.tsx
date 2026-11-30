/**
 * What the import page shows while the one request runs: an indeterminate indicator, the stage
 * the wait has reached, and "Stop waiting".
 *
 * The server answers once, with no progress, so the stages are honest about time only ("Fetching
 * the page", then after 5 s "Bringing the images over", then after 20 s "Almost done"). Each stage
 * is spoken once, by a polite status region that is mounted with the first stage. Focus moves to
 * "Stop waiting" when the wait starts, so a keyboard writer who pressed Import can leave without
 * hunting for the control. Stopping abandons the request locally; the copy on the page afterwards
 * says the draft may still have been created.
 */

import { useEffect, useRef } from 'react'

import { Button, InlineLoading, Reveal, Stack, Surface, Text } from '../../../design-system'

export interface ImportWaitingProps {
  stageText: string
  onStop: () => void
}

export const ImportWaiting = ({ stageText, onStop }: ImportWaitingProps) => {
  const stopRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    stopRef.current?.focus()
  }, [])

  return (
    <Reveal trigger="mount">
      <Surface as="section" depth="flat" aria-label="Import in progress">
        <Stack gap={4}>
          <Stack direction="row" gap={3} align="center">
            <InlineLoading task="the import" hideLabel />
            <Text recipe="body" role="status" aria-live="polite" data-import-stage>
              {stageText}
            </Text>
          </Stack>
          <Text recipe="metadata">
            Leaving this page does not undo an import that already started. Stop waiting only stops
            this page from waiting for the answer.
          </Text>
          <Stack direction="row" collapseAt={undefined} gap={3}>
            <Button ref={stopRef} tone="secondary" onClick={onStop}>
              Stop waiting
            </Button>
          </Stack>
        </Stack>
      </Surface>
    </Reveal>
  )
}

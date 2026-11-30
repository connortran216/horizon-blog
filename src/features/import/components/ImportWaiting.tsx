/**
 * What the import page shows while the one request runs: an indeterminate indicator, the stage
 * the wait has reached, and "Stop waiting".
 *
 * The server answers once, with no progress, so the stages are honest about time only ("Fetching
 * the page", then after 5 s "Bringing the images over", then after 20 s "Almost done"). Each stage
 * is spoken once, by the form's one polite status region, which is mounted before any of them. Focus moves to
 * "Stop waiting" when the wait starts, so a keyboard writer who pressed Import can leave without
 * hunting for the control. Stopping abandons the request locally; the copy on the page afterwards
 * says the draft may still have been created.
 */

import { useEffect, useRef } from 'react'
import { Box } from '@chakra-ui/react'

import { Button, InlineLoading, Reveal, Stack, Surface, Text } from '../../../design-system'

export interface ImportWaitingProps {
  onStop: () => void
}

export const ImportWaiting = ({ onStop }: ImportWaitingProps) => {
  const stopRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    stopRef.current?.focus()
  }, [])

  return (
    <Reveal trigger="mount">
      <Surface as="section" depth="flat" aria-label="Import in progress">
        <Stack gap={4}>
          <Stack direction="row" gap={3} align="center">
            {/* Decorative: the page's one status region says what stage the wait is in. */}
            <Box aria-hidden="true">
              <InlineLoading
                task="the import"
                hideLabel
                role={undefined}
                aria-live={undefined}
                aria-atomic={undefined}
              />
            </Box>
            <Text recipe="body">The import is running.</Text>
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

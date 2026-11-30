/**
 * "Embed a link": turns an address into a YouTube player or a preview card.
 *
 * The shell is Chakra's `Modal` (the design system has no dialog primitive, as in
 * `EditProfileModal`); everything inside it is the design system's. The card in
 * the preview area is the same DOM builder the editor and the reader use, mounted
 * through a ref: no `innerHTML`, so a hostile title is only ever a text node.
 */

import { useEffect, useRef } from 'react'
import {
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
} from '@chakra-ui/react'

import { Button, Field, Input, Stack, Text } from '../../../../design-system'
import { buildLinkCard } from '../../../../components/editor/embeds'
import type { EmbedInsert } from '../../../../components/editor/embedInsert'
import { space } from '../../../../theme/tokens'
import { useEmbedDialog, type EmbedDialogController } from '../useEmbedDialog'

const formatStart = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60)

  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

const CardPreview = ({ controller }: { controller: EmbedDialogController }) => {
  const hostRef = useRef<HTMLDivElement>(null)
  const { card } = controller

  useEffect(() => {
    const host = hostRef.current

    if (!host) {
      return undefined
    }

    const element = card ? buildLinkCard(card) : null
    host.replaceChildren(...(element ? [element] : []))

    return () => host.replaceChildren()
  }, [card])

  return <div ref={hostRef} />
}

export const statusMessage = (controller: EmbedDialogController): string => {
  const { phase, classification, card, error } = controller

  if (phase === 'loading') return 'Loading preview'
  if (phase === 'youtube' && classification.kind === 'youtube') {
    return classification.start
      ? `YouTube video ${classification.id}, starting at ${formatStart(classification.start)}`
      : `YouTube video ${classification.id}`
  }
  if (phase === 'card' && card) return `Preview ready: ${card.title ?? card.site_name}`
  if (error) return error.message

  return ''
}

export interface EmbedLinkFormProps {
  controller: EmbedDialogController
}

export const EmbedLinkForm = ({ controller }: EmbedLinkFormProps) => {
  const { phase, classification, error, waiting } = controller

  return (
    <Stack gap={4}>
      <Field
        label="Link"
        hint="A YouTube video becomes a player. Other links become a preview card."
        error={controller.fieldError ?? undefined}
      >
        <Input
          value={controller.value}
          onChange={(event) => controller.setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void controller.requestPreview()
            }
          }}
          placeholder="https://"
          type="url"
          autoComplete="off"
          inputMode="url"
        />
      </Field>

      {phase === 'youtube' && classification.kind === 'youtube' ? (
        <Text textStyle="meta">Plays from youtube-nocookie.com.</Text>
      ) : null}

      {phase === 'card' ? <CardPreview controller={controller} /> : null}

      <div role="status" aria-live="polite">
        {statusMessage(controller)}
      </div>

      {error?.kind === 'offline' ? (
        <Button tone="quiet" onClick={() => void controller.requestPreview()}>
          Try again
        </Button>
      ) : null}

      {waiting ? (
        <Text textStyle="meta">Preview is paused. You can still insert the plain link.</Text>
      ) : null}
    </Stack>
  )
}

export interface EmbedLinkDialogProps {
  isOpen: boolean
  onClose: () => void
  /** The editor's insert callback; null while no editor has asked. */
  insert: ((payload: EmbedInsert) => boolean) | null
}

export const EmbedLinkDialog = ({ isOpen, onClose, insert }: EmbedLinkDialogProps) => {
  const controller = useEmbedDialog({ isOpen, insert, onClose })
  const { phase, waiting, canInsertPlainLink } = controller
  const offersPlainLink = canInsertPlainLink && (phase === 'card' || phase === 'error')

  return (
    <Modal isOpen={isOpen} onClose={controller.close} size="lg">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Embed a link</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <EmbedLinkForm controller={controller} />
        </ModalBody>

        <ModalFooter gap={space[3]}>
          <Button tone="quiet" onClick={controller.close}>
            Cancel
          </Button>
          {offersPlainLink ? (
            <Button tone="secondary" onClick={controller.insertPlainLink}>
              Insert as plain link
            </Button>
          ) : null}
          {phase === 'youtube' ? (
            <Button tone="primary" onClick={controller.insertVideo}>
              Insert video
            </Button>
          ) : phase === 'card' ? (
            <Button tone="primary" onClick={controller.insertCard}>
              Insert card
            </Button>
          ) : (
            <Button
              tone="primary"
              onClick={() => void controller.requestPreview()}
              isLoading={phase === 'loading'}
              loadingLabel="Loading preview"
              isDisabled={waiting}
            >
              Preview
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

export default EmbedLinkDialog

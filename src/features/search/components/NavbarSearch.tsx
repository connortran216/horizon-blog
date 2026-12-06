/**
 * The header's search, from `sm` up: an icon button that opens `SearchPanel` as a palette over the
 * page. Below `sm` the same panel sits at the top of the mobile menu instead (`Navbar`), because
 * the 320 px bar has no room for another 44 px control.
 *
 * The trigger is an icon and never a field: a page that has its own search field (the blog
 * archive) would otherwise show two fields that look alike and do different things. `/` and
 * Cmd/Ctrl+K open the same palette from anywhere on the page that is not a text field - the editor
 * binds Cmd/Ctrl+K to "insert link", and a reader typing a slash into a comment is typing a slash.
 *
 * Chakra's `Modal` supplies the dialog: focus moves to the field on open and returns to the trigger
 * on close, Escape closes, and the content is unmounted while closed, so nothing is requested until
 * it opens and closing aborts a request still in flight and clears the field. It also closes on any
 * location change.
 */

import { useEffect, useRef } from 'react'
import { Modal, ModalBody, ModalContent, ModalOverlay, useDisclosure } from '@chakra-ui/react'
import { FiSearch } from 'react-icons/fi'
import { useLocation } from 'react-router-dom'

import { IconButton } from '../../../design-system'
import { space } from '../../../theme/tokens'
import { opensSearch } from '../search.logic'
import SearchPanel from './SearchPanel'

const TRIGGER_LABEL = 'Search Horizon'

const NavbarSearch = () => {
  const { isOpen, onOpen, onClose } = useDisclosure()
  const fieldRef = useRef<HTMLInputElement>(null)
  /*
   * Where focus goes back to: the trigger that was pressed, or whatever held focus when a shortcut
   * opened the palette. Stated rather than left to the dialog, because Safari does not focus a
   * button on click, so "the element focused before opening" would be the page body there.
   */
  const openerRef = useRef<HTMLElement | null>(null)
  const openFrom = (opener: HTMLElement | null) => {
    openerRef.current = opener
    onOpen()
  }
  const location = useLocation()

  useEffect(() => {
    onClose()
  }, [location.pathname, location.search, onClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!opensSearch(event)) return
      event.preventDefault()
      openFrom(document.activeElement instanceof HTMLElement ? document.activeElement : null)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onOpen])

  return (
    <>
      <IconButton
        label={TRIGGER_LABEL}
        tone="quiet"
        icon={<FiSearch />}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={(event) => openFrom(event.currentTarget)}
        display={{ base: 'none', sm: 'inline-flex' }}
      />

      <Modal
        isOpen={isOpen}
        onClose={onClose}
        initialFocusRef={fieldRef}
        finalFocusRef={openerRef}
        size="xl"
        motionPreset="none"
      >
        <ModalOverlay />
        {/* Well clear of the header, so it reads as a layer over the page and not as a menu hanging off the trigger. */}
        <ModalContent
          aria-label={TRIGGER_LABEL}
          mt="15vh"
          mx={space[4]}
          bg="bg.elevated"
          borderRadius="card"
          overflow="hidden"
        >
          <ModalBody p={0}>
            <SearchPanel variant="palette" onDone={onClose} inputRef={fieldRef} />
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  )
}

export default NavbarSearch

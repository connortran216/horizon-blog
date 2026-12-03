/**
 * The header's search, from `sm` up: a trigger that opens `SearchPanel` as a palette over the page.
 * Below `sm` the same panel sits at the top of the mobile menu instead (`Navbar`), because the
 * 320 px bar has no room for another 44 px control.
 *
 * The trigger is a field-shaped button where the bar has room for one (`xl` up; a signed-in bar wraps its links below that) and an icon button
 * below that. Both open the same palette, and so do `/` and Cmd/Ctrl+K from anywhere on the page
 * that is not a text field - the editor binds Cmd/Ctrl+K to "insert link", and a reader typing a
 * slash into a comment is typing a slash.
 *
 * Chakra's `Modal` supplies the dialog: focus moves to the field on open and returns to the trigger
 * on close, Escape closes, and the content is unmounted while closed, so nothing is requested until
 * it opens and closing aborts a request still in flight and clears the field. It also closes on any
 * location change, including an Enter that only changes `?q=`.
 */

import { useEffect, useRef } from 'react'
import {
  Box,
  Modal,
  ModalBody,
  ModalContent,
  ModalOverlay,
  chakra,
  useDisclosure,
} from '@chakra-ui/react'
import { FiSearch } from 'react-icons/fi'
import { useLocation } from 'react-router-dom'

import { IconButton, Text } from '../../../design-system'
import { componentTokens, space, transitionFor } from '../../../theme/tokens'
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
      <chakra.button
        type="button"
        aria-label={TRIGGER_LABEL}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={(event) => openFrom(event.currentTarget)}
        display={{ base: 'none', xl: 'inline-flex' }}
        alignItems="center"
        gap={space[3]}
        minH={componentTokens.control.minTouchTarget}
        minW="200px"
        ps={space[4]}
        pe={space[3]}
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="tag"
        bg="bg.surface"
        color="text.muted"
        cursor="text"
        transition={transitionFor('border-color', 'fast')}
        _hover={{ borderColor: 'border.control' }}
      >
        <FiSearch aria-hidden="true" />
        <Text as="span" recipe="metadata" flex="1" textAlign="start">
          Search
        </Text>
        <Box
          as="kbd"
          aria-hidden="true"
          px={space[2]}
          borderWidth="1px"
          borderColor="border.subtle"
          borderRadius="control"
          fontFamily="inherit"
          fontSize="xs"
          lineHeight="tall"
        >
          /
        </Box>
      </chakra.button>
      <IconButton
        label={TRIGGER_LABEL}
        tone="quiet"
        icon={<FiSearch />}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={(event) => openFrom(event.currentTarget)}
        display={{ base: 'none', sm: 'inline-flex', xl: 'none' }}
      />

      <Modal
        isOpen={isOpen}
        onClose={onClose}
        initialFocusRef={fieldRef}
        finalFocusRef={openerRef}
        size="xl"
        scrollBehavior="inside"
        motionPreset="none"
      >
        <ModalOverlay />
        <ModalContent aria-label={TRIGGER_LABEL} mt={space[16]} mx={space[4]} bg="bg.elevated">
          <ModalBody p={space[4]}>
            <SearchPanel onDone={onClose} inputRef={fieldRef} />
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  )
}

export default NavbarSearch

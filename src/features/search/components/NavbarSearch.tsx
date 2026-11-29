/**
 * The header's search, from `sm` up: an icon button that opens `SearchPanel` in a popover under the
 * bar. Below `sm` the same panel sits at the top of the mobile menu instead (`Navbar`), because the
 * 320 px bar has no room for another 44 px control.
 *
 * Chakra's `Popover` supplies what a disclosure needs: `aria-expanded` and `aria-controls` on the
 * trigger, focus moved to the field on open, Escape and focus return, and no focus trap, so Tab
 * leaves the panel (and closes it) like any other control. The content is lazy: nothing is mounted
 * or requested while it is closed, and closing aborts a request still in flight and clears the
 * field. It also closes on any location change, including an Enter that only changes `?q=`.
 */

import { useEffect, useRef } from 'react'
import {
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  useDisclosure,
} from '@chakra-ui/react'
import { FiSearch } from 'react-icons/fi'
import { useLocation } from 'react-router-dom'

import { IconButton, type IconButtonProps } from '../../../design-system'
import { space } from '../../../theme/tokens'
import SearchPanel from './SearchPanel'

type NavbarSearchProps = Omit<IconButtonProps, 'label' | 'icon' | 'tone'>

const NavbarSearch = (props: NavbarSearchProps) => {
  const { isOpen, onOpen, onClose } = useDisclosure()
  const fieldRef = useRef<HTMLInputElement>(null)
  const location = useLocation()

  useEffect(() => {
    onClose()
  }, [location.pathname, location.search, onClose])

  return (
    <Popover
      isOpen={isOpen}
      onOpen={onOpen}
      onClose={onClose}
      placement="bottom-end"
      isLazy
      lazyBehavior="unmount"
      returnFocusOnClose
      initialFocusRef={fieldRef}
    >
      <PopoverTrigger>
        <IconButton label="Search Horizon" tone="quiet" icon={<FiSearch />} {...props} />
      </PopoverTrigger>
      <PopoverContent
        aria-label="Search Horizon"
        w={{ base: 'calc(100vw - 32px)', md: '480px' }}
        maxW="calc(100vw - 32px)"
        bg="bg.elevated"
      >
        <PopoverBody p={space[4]} maxH="calc(100dvh - 96px)" overflowY="auto">
          <SearchPanel onDone={onClose} inputRef={fieldRef} />
        </PopoverBody>
      </PopoverContent>
    </Popover>
  )
}

export default NavbarSearch

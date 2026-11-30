/**
 * The header's language order control, from `sm` up.
 *
 * It says which language comes first in the lists ("Both languages", "English first",
 * "Vietnamese first"); it does not filter. Chakra's `Menu` with a radio option group, as
 * `UserMenu` uses Chakra's `Menu` for the account: roving focus, typeahead, Escape returning
 * focus to the trigger and `menuitemradio` items with `aria-checked` all come with it. Below
 * `sm` the same choice lives in the mobile menu as `LanguagePriorityRadios`.
 */

import { Box, Menu, MenuButton, MenuItemOption, MenuList, MenuOptionGroup } from '@chakra-ui/react'
import { FiGlobe } from 'react-icons/fi'

import { Button } from '../../design-system'
import { componentTokens, space } from '../../theme/tokens'
import { useAccountPreferences } from '../../context/AccountPreferencesContext'
import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import {
  LANGUAGE_PRIORITY_OPTIONS,
  languageOptionLabel,
  languageOptionShortLabel,
  parseLanguagePriority,
} from '../../core/utils/language-priority'

const LanguagePriorityMenu = () => {
  const { priority } = useLanguagePriority()
  const { chooseLanguageOrder } = useAccountPreferences()

  return (
    <Menu>
      {/*
        The accessible name carries the control's name and the current choice. The short visible
        label (from `xl`) is always part of that name, so a voice-control user can say what they see.
      */}
      <MenuButton
        as={Button}
        tone="quiet"
        aria-label={`Language order: ${languageOptionLabel(priority)}`}
        iconStart={<FiGlobe aria-hidden="true" />}
        minW={componentTokens.control.minTouchTarget}
        display={{ base: 'none', sm: 'inline-flex' }}
      >
        <Box as="span" display={{ base: 'none', xl: 'inline' }}>
          {languageOptionShortLabel(priority)}
        </Box>
      </MenuButton>
      <MenuList bg="bg.surface" borderColor="border.subtle">
        <MenuOptionGroup
          type="radio"
          title="Language order"
          value={priority}
          onChange={(value) => chooseLanguageOrder(parseLanguagePriority(value))}
        >
          {LANGUAGE_PRIORITY_OPTIONS.map((option) => (
            <MenuItemOption
              key={option}
              value={option}
              bg="transparent"
              minH={componentTokens.control.minTouchTarget}
              px={space[4]}
              _hover={{ bg: 'action.subtle' }}
              _focus={{ bg: 'action.subtle' }}
            >
              {languageOptionLabel(option)}
            </MenuItemOption>
          ))}
        </MenuOptionGroup>
      </MenuList>
    </Menu>
  )
}

export default LanguagePriorityMenu

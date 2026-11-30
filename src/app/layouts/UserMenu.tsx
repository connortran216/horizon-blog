/**
 * The signed-in reader's menu.
 *
 * Chakra's `Menu` stays: the design system has no menu of its own, and a
 * dismissible popup with roving focus and typeahead is not something to
 * reimplement in a shell component. What changed is that it no longer carries
 * the theme toggle. That control used to live here, which meant a reader who
 * was not signed in had no way to switch to dark at all - it is in the header
 * now, beside this menu, for everyone.
 *
 * `colorMode` and `onToggleColorMode` went with it, so this component no longer
 * takes them.
 */

import {
  Avatar,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
} from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'

import { componentTokens, space } from '../../theme/tokens'
import { useAccountPreferences } from '../../context/AccountPreferencesContext'
import { useLanguagePriority } from '../../context/LanguagePriorityContext'
import { User } from '../../core'
import {
  LANGUAGE_PRIORITY_OPTIONS,
  languageOptionLabel,
  parseLanguagePriority,
} from '../../core/utils/language-priority'
import { can } from '../../core/authorization/authorization'

interface UserMenuProps {
  user: User
  onLogout: () => Promise<void>
  isLoggingOut: boolean
}

const UserMenu = ({ user, onLogout, isLoggingOut }: UserMenuProps) => {
  const canReadAnalytics = can(user.authorization, 'analytics:read:own')
  const canAssignRoles = can(user.authorization, 'roles:assign')
  const canManageTopics = can(user.authorization, 'taxonomy:manage')
  const { priority } = useLanguagePriority()
  const { chooseLanguageOrder } = useAccountPreferences()

  return (
    <Menu>
      {/*
        The trigger is the avatar, so it needs a name of its own - the image has
        none a screen reader can use, and "open menu" would not say whose.
      */}
      <MenuButton
        aria-label={`Account menu for ${user.username}`}
        borderRadius="full"
        minH={componentTokens.control.minTouchTarget}
        minW={componentTokens.control.minTouchTarget}
        display="inline-flex"
        alignItems="center"
        justifyContent="center"
      >
        <Avatar size="sm" src={user.avatar} name={user.username} />
      </MenuButton>
      <MenuList bg="bg.surface" borderColor="border.subtle">
        <MenuItem
          as={RouterLink}
          to={`/profile/${user.username}`}
          bg="transparent"
          minH={componentTokens.control.minTouchTarget}
          px={space[4]}
          _hover={{ bg: 'action.subtle' }}
          _focus={{ bg: 'action.subtle' }}
        >
          Profile
        </MenuItem>
        {canReadAnalytics ? (
          <MenuItem
            as={RouterLink}
            to="/analytics"
            bg="transparent"
            minH={componentTokens.control.minTouchTarget}
            px={space[4]}
            _hover={{ bg: 'action.subtle' }}
            _focus={{ bg: 'action.subtle' }}
          >
            Analytics
          </MenuItem>
        ) : null}
        {canManageTopics ? (
          <MenuItem
            as={RouterLink}
            to="/admin/topics"
            bg="transparent"
            minH={componentTokens.control.minTouchTarget}
            px={space[4]}
            _hover={{ bg: 'action.subtle' }}
            _focus={{ bg: 'action.subtle' }}
          >
            Topics
          </MenuItem>
        ) : null}
        {canAssignRoles ? (
          <MenuItem
            as={RouterLink}
            to="/admin/access"
            bg="transparent"
            minH={componentTokens.control.minTouchTarget}
            px={space[4]}
            _hover={{ bg: 'action.subtle' }}
            _focus={{ bg: 'action.subtle' }}
          >
            Access management
          </MenuItem>
        ) : null}
        <MenuDivider />
        {/*
          Signed-in readers keep the language order here rather than in the header; guests have
          the header control. The choice is written to the account as well as the browser.
        */}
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
        <MenuDivider />
        <MenuItem
          onClick={() => void onLogout()}
          isDisabled={isLoggingOut}
          bg="transparent"
          minH={componentTokens.control.minTouchTarget}
          px={space[4]}
          _hover={{ bg: 'action.subtle' }}
          _focus={{ bg: 'action.subtle' }}
        >
          {isLoggingOut ? 'Signing out...' : 'Sign out'}
        </MenuItem>
      </MenuList>
    </Menu>
  )
}

export default UserMenu

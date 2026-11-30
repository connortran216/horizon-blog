/**
 * The site header, on the design system.
 *
 * Everything visual here comes from `componentTokens.header`, which the system
 * has always defined and nothing ever used: the bar's fill, its border, its two
 * heights, and the rest/active/hover colours that `NavItem` reads. The bar was
 * previously a `Glassmorphism` wrapper around raw Chakra, so the one component
 * every reader sees on every route was the one component still on the old
 * system.
 *
 * Three behaviours changed, and each was a defect rather than a preference:
 *
 * - **The current page is now marked.** `NavItem` renders React Router's
 *   `NavLink`, which writes `aria-current="page"` itself. The old
 *   `NavLinkButton` was a plain `Button` inside a `Link` and marked nothing, so
 *   the navigation never said where you were.
 * - **Sign in is a link, not a button inside one.** It used to be
 *   `<RouterLink><AnimatedPrimaryButton>`, which nests an interactive control
 *   inside another - two tab stops for one destination, and invalid HTML.
 *   `ActionLink` at primary weight is a real `a` wearing the Button recipe.
 * - **The theme toggle is available to everyone.** It used to live inside
 *   `UserMenu`, which only renders for a signed-in user, so a reader who was
 *   not signed in could not switch to dark at all.
 */

import { useEffect, useRef, useState } from 'react'
import { Box, Flex, useDisclosure, useOutsideClick, useToast } from '@chakra-ui/react'
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom'

import {
  ActionLink,
  Button,
  ContentContainer,
  IconButton,
  NavItem,
  NavTrack,
  Reveal,
  Stack,
  ThemeToggle,
} from '../../design-system'
import { MorphIcon } from '../../design-system/motion'
import { componentTokens, layout, space, transitionFor } from '../../theme/tokens'
import NavbarSearch from '../../features/search/components/NavbarSearch'
import SearchPanel from '../../features/search/components/SearchPanel'
import { NotificationBell } from '../../features/notifications/components/NotificationBell'
import { useNotificationCount } from '../../features/notifications/NotificationCountContext'
import { badgeText, menuButtonLabel } from '../../features/notifications/notificationCount.logic'
import { useAccountPreferences } from '../../context/AccountPreferencesContext'
import { useAuth } from '../../context/AuthContext'
import { getBlogService, toPublicPostPath } from '../../core'
import BrandLogo from '../../components/ui/BrandLogo'
import '../../features/editor/editor.window'
import LanguagePriorityMenu from './LanguagePriorityMenu'
import LanguagePriorityRadios from './LanguagePriorityRadios'
import UserMenu from './UserMenu'
import { SITE_LINKS } from './nav-links'
import { can } from '../../core/authorization/authorization'
import {
  headerSurface,
  isAtTop,
  opensOnField,
  shouldCloseOnKey,
  writeEntryPath,
} from './navbar.logic'

/**
 * Which site links leave the bar at the narrower widths. The mobile menu lists all of them; at the
 * widths between, About (until 830px) and Contact (until `lg`) are reachable from the footer.
 */
const navItemDisplay = (path: string) => {
  if (path === '/contact') return { base: 'none', lg: 'inline-flex' }
  if (path === '/about') return { base: 'none', navAbout: 'inline-flex' }
  return undefined
}

const Navbar = () => {
  const { isOpen, onToggle, onClose } = useDisclosure()
  const headerRef = useRef<HTMLElement>(null)
  useOutsideClick({ ref: headerRef, handler: onClose, enabled: isOpen })
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const { user, logout } = useAuth()
  const { count: unread } = useNotificationCount()
  const { chooseTheme } = useAccountPreferences()
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => {
    onClose()
  }, [location.pathname, onClose])
  const isEditorPage = location.pathname === '/blog-editor'
  const [atTop, setAtTop] = useState(true)
  const surface = headerSurface({ overField: opensOnField(location.pathname), atTop })

  /*
   * One passive scroll listener, coalesced to a frame. The bar only needs to
   * know whether the page is at the top; it re-renders when that flips, not
   * on every scroll event.
   */
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      setAtTop(isAtTop(window.scrollY))
    }
    const onScroll = () => {
      if (frame === 0) {
        frame = window.requestAnimationFrame(read)
      }
    }

    read()
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [])
  const toast = useToast()
  const [editorState, setEditorState] = useState<{
    title: string
    content_markdown: string
    handlePublish?: () => Promise<boolean>
  }>({ title: '', content_markdown: '' })
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const canWrite = can(user?.authorization, 'content:manage:own')
  const writeTo = writeEntryPath({ signedIn: Boolean(user), canWrite })

  useEffect(() => {
    const checkEditorState = () => {
      if (window.editorState) {
        setEditorState(window.editorState)
      }
    }

    checkEditorState()
    const interval = setInterval(checkEditorState, 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    // Only bound while the mobile menu is open, and torn down on close or
    // unmount: a listener that outlived the menu would still be reachable
    // (harmless in this handler, but the wrong lifecycle to build on) and
    // would keep the check running on every keystroke for no reason.
    if (!isOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldCloseOnKey(event.key, isOpen)) {
        onClose()
        // Escape must hand focus back to the trigger it came from - the
        // "predictable focus" half of US4 AC5 - rather than letting it fall
        // to the document body.
        menuTriggerRef.current?.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const handleLogout = async () => {
    if (isLoggingOut) {
      return
    }

    setIsLoggingOut(true)
    try {
      const result = await logout()
      if (!result.serverRevoked) {
        toast({
          title: 'Signed out on this tab',
          description:
            'Server revocation could not be confirmed. Sign in again only after checking your connection.',
          status: 'warning',
          duration: 5000,
          isClosable: true,
        })
      }
      navigate('/')
    } finally {
      setIsLoggingOut(false)
    }
  }

  const handlePublish = async () => {
    if (editorState.handlePublish) {
      await editorState.handlePublish()
      return
    }

    if (!editorState.title?.trim()) {
      toast({
        title: 'Error',
        description: 'Title is required',
        status: 'error',
        duration: 3000,
        isClosable: true,
      })
      return
    }

    try {
      const post = await getBlogService().publishPost(null, {
        title: editorState.title.trim(),
        content_markdown: editorState.content_markdown,
        content_json: '{}',
      })

      toast({
        title: 'Success',
        description: 'Your blog is now live.',
        status: 'success',
        duration: 3000,
        isClosable: true,
      })

      const { particleSystem } = await import('../../components/core/animations/ParticleSystem')
      particleSystem.showSuccessParticles()
      navigate(toPublicPostPath(post.id))
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to publish your story. Please try again.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      })
    }
  }

  return (
    <Box
      as="header"
      ref={headerRef}
      className="app-navbar"
      position="sticky"
      top={0}
      /*
       * Chakra's own `sticky` step. The bar used to write `zIndex={1000}`, which
       * sits above the toast layer and below nothing in particular; the named
       * step keeps it under `AppFrame`'s skip link, which has to stay reachable
       * over the header it skips past.
       */
      zIndex="sticky"
      bg={surface.floating ? componentTokens.header.bg : 'transparent'}
      borderBottom="1px solid"
      borderColor={surface.floating ? componentTokens.header.border : 'transparent'}
      transition={`${transitionFor('background-color', 'navigation')}, ${transitionFor('border-color', 'navigation')}`}
    >
      <ContentContainer
        /*
         * B-1 (specs/021-contact-editorial-letter): at 320 the brand mark was
         * already on its icon-only variant (32px) below `sm`, and "Sign in"
         * still measured 66x44 across two lines - its natural single-line
         * box needs 85px (52.6px of text plus the control's 16px/side
         * padding) but only 66px was left after the menu button, the brand
         * icon, and the two-button theme toggle (44+44px plus its own
         * padding). The icon-only brand mark (tried first, per plan section
         * 4) was not enough on its own, and one token step of gutter
         * (16px -> 12px, +8px total) still falls 11px short. Dropping the
         * header's own side gutter to `space[1]` (4px) at the narrowest
         * width - a local override, not a change to `containerGutter` - frees
         * 24px, landing "Sign in" at ~90px with a real margin instead of a
         * one-pixel one. `sm` and up keep the system's normal 24px gutter.
         */
        px={{ base: space[1], sm: space[6] }}
      >
        <Flex
          minH={{ base: layout.header.mobile, sm: layout.header.desktop }}
          alignItems="center"
          justifyContent="space-between"
          gap={space[4]}
        >
          <Reveal trigger="mount">
            <Flex alignItems="center" gap={{ base: space[4], sm: space[8] }} minW={0}>
              <IconButton
                ref={menuTriggerRef}
                label={menuButtonLabel(isOpen, user ? unread : 0)}
                tone="quiet"
                icon={
                  <Box as="span" position="relative" display="inline-flex">
                    <MorphIcon name={isOpen ? 'close' : 'menu'} />
                    {user && unread > 0 && !isOpen ? (
                      <Box
                        as="span"
                        aria-hidden="true"
                        data-unread-dot
                        position="absolute"
                        top={0}
                        insetInlineEnd={0}
                        transform="translate(50%, -50%)"
                        w={space[2]}
                        h={space[2]}
                        borderRadius="full"
                        bg={componentTokens.control.solidBg}
                      />
                    ) : null}
                  </Box>
                }
                display={{ sm: 'none' }}
                onClick={onToggle}
                aria-expanded={isOpen}
                aria-controls="site-navigation-mobile"
              />

              <Box
                as={RouterLink}
                to="/"
                aria-label="Horizon home"
                display="inline-flex"
                alignItems="center"
                justifyContent="center"
                lineHeight="0"
                flexShrink={0}
                // The wordmark is 38px tall on its own; the link around it is a
                // target like any other and takes the system's 44px floor.
                minH={componentTokens.control.minTouchTarget}
                /*
                 * B-2 (specs/021-contact-editorial-letter): below `sm` the icon
                 * variant is a 32px square (`BrandLogo`'s own `icon` dimensions),
                 * short of the 44px width the control contract asks for (RR-006;
                 * measured 32x44 before this fix). `minW` gives the link a real
                 * 44px hit area; the matching `-6px` margin (half of the 12px
                 * gap between 32 and 44) keeps that hit area from also widening
                 * the header's flex layout, so it does not eat into the room B-1
                 * needs for "Sign in" - the icon renders at the same visual spot,
                 * just with its click target bleeding into the surrounding gaps.
                 * `sm` and up show the full wordmark, already well past 44px, so
                 * neither override applies there.
                 */
                minW={{ base: componentTokens.control.minTouchTarget, sm: 'auto' }}
                mx={{ base: '-6px', sm: 0 }}
              >
                <BrandLogo variant="icon" display={{ base: 'block', sm: 'none' }} />
                <BrandLogo variant="full" display={{ base: 'none', sm: 'block' }} />
              </Box>

              {/*
                One travelling indicator for the set: the current-page bar
                slides to the new item on navigation, a signal on its leading
                end. The items keep `aria-current`; the track only draws.
              */}
              <NavTrack
                as="nav"
                aria-label="Site"
                gap={space[1]}
                display={{ base: 'none', sm: 'flex' }}
                minW={0}
              >
                {SITE_LINKS.map((link) => (
                  <NavItem
                    key={link.path}
                    to={link.path}
                    // The lowest-priority links leave the bar until `lg` (Contact) and `navAbout` (About),
                    // as "Write" does below `sm`, so the links never run under the search, language,
                    // theme and account controls.
                    display={navItemDisplay(link.path)}
                  >
                    {link.name}
                  </NavItem>
                ))}
              </NavTrack>
            </Flex>
          </Reveal>

          <Reveal trigger="mount" delay={0.1}>
            <Flex alignItems="center" gap={space[3]}>
              <NavbarSearch display={{ base: 'none', sm: 'inline-flex' }} />
              {user ? null : <LanguagePriorityMenu />}
              <ThemeToggle onModeChange={chooseTheme} />

              {/*
                Everyone is offered "Write". Writers keep it in the bar at every
                width; for anyone else it hides below `sm` (it is in the mobile
                menu) so "Sign in" keeps its room at 320px (B-1 above).
              */}
              {!isEditorPage ? (
                <NavItem
                  to={writeTo}
                  display={user && canWrite ? 'inline-flex' : { base: 'none', sm: 'inline-flex' }}
                >
                  Write
                </NavItem>
              ) : null}

              {user && canWrite && isEditorPage ? (
                <Button tone="primary" onClick={handlePublish}>
                  Publish
                </Button>
              ) : null}

              {user ? <NotificationBell display={{ base: 'none', sm: 'inline-flex' }} /> : null}

              {user ? (
                <UserMenu user={user} onLogout={handleLogout} isLoggingOut={isLoggingOut} />
              ) : (
                <ActionLink to="/login" weight="primary">
                  Sign in
                </ActionLink>
              )}
            </Flex>
          </Reveal>
        </Flex>

        {isOpen ? (
          <Box
            id="site-navigation-mobile"
            position="absolute"
            top="100%"
            insetInline={0}
            px={space[4]}
            py={space[4]}
            display={{ sm: 'none' }}
            bg={componentTokens.header.bg}
            borderBottom="1px solid"
            borderColor={componentTokens.header.border}
            maxH={`calc(100dvh - ${layout.header.mobile})`}
            overflowY="auto"
            overscrollBehavior="contain"
          >
            <Box mb={space[4]}>
              <SearchPanel onDone={onClose} />
            </Box>
            <Stack as="nav" aria-label="Site" gap={1}>
              {user ? (
                <NavItem to="/notifications" onClick={onClose} justifyContent="start">
                  Notifications{unread > 0 ? ` (${badgeText(unread)})` : ''}
                </NavItem>
              ) : null}
              {SITE_LINKS.map((link) => (
                <NavItem key={link.path} to={link.path} onClick={onClose} justifyContent="start">
                  {link.name}
                </NavItem>
              ))}
              <NavItem to={writeTo} onClick={onClose} justifyContent="start">
                Write
              </NavItem>
            </Stack>
            {user ? null : (
              <Box mt={space[4]} px={space[3]}>
                <LanguagePriorityRadios />
              </Box>
            )}
          </Box>
        ) : null}
      </ContentContainer>
    </Box>
  )
}

export default Navbar

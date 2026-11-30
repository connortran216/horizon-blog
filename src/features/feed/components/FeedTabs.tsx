/**
 * Latest / For you / Following, for a signed-in reader, and the one panel that holds the list.
 *
 * The design system has no tab primitive, so this is Chakra's `Tabs` dressed like
 * `ProfilePostsSection`: a real `tablist` with arrow keys and automatic activation. The selected tab
 * is the URL's (`feed`), so the control holds no state of its own. The list is not a Chakra
 * `TabPanel` (the page keeps its own composition and it is one list, not three), so `FeedPanel` is
 * a `role="tabpanel"` with a fixed id that every tab controls and that is labelled by the selected
 * tab. Moving along the row with the arrow keys replaces the history entry; a click or Enter
 * pushes it. At 320 px the row scrolls sideways inside itself, not the page.
 */

import { forwardRef, useRef, type ReactNode } from 'react'
import { Box, TabList, Tabs, chakra, useTab, useTabsStyles, type TabProps } from '@chakra-ui/react'

import { Stack } from '../../../design-system'
import { componentTokens, radii, space } from '../../../theme/tokens'
import type { FeedTab } from '../feedQuery.logic'

export const FEED_TABS_ID = 'feed-tabs'
export const FEED_PANEL_ID = 'feed-panel'
/** The id Chakra gives the tab at `index` for a `Tabs` with `FEED_TABS_ID` (Chakra prefixes `tabs-`). */
export const feedTabId = (index: number) => `tabs-${FEED_TABS_ID}--tab-${index}`

export const FEED_TABS: ReadonlyArray<{ id: FeedTab; label: string }> = [
  { id: 'latest', label: 'Latest' },
  { id: 'for-you', label: 'For you' },
  { id: 'following', label: 'Following' },
]

const tabStyle = {
  borderRadius: radii.tag,
  paddingInline: componentTokens.control.paddingX,
  minHeight: componentTokens.control.minTouchTarget,
  flexShrink: 0,
  whiteSpace: 'nowrap',
  bg: componentTokens.workspace.bg,
  color: componentTokens.control.quietFg,
  transitionProperty: 'common',
  transitionDuration: componentTokens.control.transition,
  transitionTimingFunction: 'standard',
  _selected: {
    bg: componentTokens.control.quietHoverBg,
    color: componentTokens.control.solidBg,
  },
} as const

const FeedTabButton = forwardRef<HTMLElement, TabProps>((props, ref) => {
  const tabProps = useTab({ ...props, ref })
  const styles = useTabsStyles()

  return (
    <chakra.button {...tabProps} aria-controls={FEED_PANEL_ID} __css={styles.tab} {...tabStyle} />
  )
})
FeedTabButton.displayName = 'FeedTabButton'

const ARROW_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])

interface FeedTabsProps {
  feed: FeedTab
  onSelect: (tab: FeedTab, mode: 'push' | 'replace') => void
}

const FeedTabs = ({ feed, onSelect }: FeedTabsProps) => {
  const viaArrow = useRef(false)

  return (
    <Tabs
      id={FEED_TABS_ID}
      variant="unstyled"
      index={Math.max(
        0,
        FEED_TABS.findIndex((tab) => tab.id === feed),
      )}
      onChange={(index) => {
        onSelect(FEED_TABS[index].id, viaArrow.current ? 'replace' : 'push')
        viaArrow.current = false
      }}
    >
      <TabList
        aria-label="Choose a list"
        gap={space[3]}
        flexWrap="nowrap"
        overflowX="auto"
        maxW="100%"
        onKeyDownCapture={(event) => {
          viaArrow.current = ARROW_KEYS.has(event.key)
        }}
        onClickCapture={() => {
          viaArrow.current = false
        }}
      >
        {FEED_TABS.map((tab) => (
          <FeedTabButton key={tab.id}>{tab.label}</FeedTabButton>
        ))}
      </TabList>
    </Tabs>
  )
}

interface FeedPanelProps {
  feed: FeedTab
  /** Only a signed-in reader has tabs; for anyone else the list is drawn as it always was. */
  active: boolean
  children: ReactNode
}

export const FeedPanel = ({ feed, active, children }: FeedPanelProps) => {
  if (!active) return <>{children}</>

  return (
    <Box
      role="tabpanel"
      id={FEED_PANEL_ID}
      aria-labelledby={feedTabId(
        Math.max(
          0,
          FEED_TABS.findIndex((tab) => tab.id === feed),
        ),
      )}
      minW={0}
    >
      <Stack gap={12}>{children}</Stack>
    </Box>
  )
}

export default FeedTabs

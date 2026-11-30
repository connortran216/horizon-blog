/**
 * Latest / For you / Following, for a signed-in reader.
 *
 * The design system has no tab primitive, so this is Chakra's `Tabs` dressed like
 * `ProfilePostsSection`: a real `tablist` with arrow keys and automatic activation. The selected tab
 * is the URL's (`feed`), so the control holds no state of its own. The list below is not a
 * `TabPanel`: the page keeps drawing it with its own composition, and the tabs only name it. So each
 * tab is built from Chakra's `useTab` without the `aria-controls` it would write, which would point
 * at panels that do not exist. At 320 px the row scrolls sideways inside itself, not the page.
 */

import { forwardRef } from 'react'
import { TabList, Tabs, chakra, useTab, useTabsStyles, type TabProps } from '@chakra-ui/react'

import { componentTokens, radii, space } from '../../../theme/tokens'
import type { FeedTab } from '../feedQuery.logic'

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
  const { 'aria-controls': ariaControls, ...tabProps } = useTab({ ...props, ref })
  void ariaControls
  const styles = useTabsStyles()

  return <chakra.button {...tabProps} __css={styles.tab} {...tabStyle} />
})
FeedTabButton.displayName = 'FeedTabButton'

interface FeedTabsProps {
  feed: FeedTab
  onSelect: (tab: FeedTab) => void
}

const FeedTabs = ({ feed, onSelect }: FeedTabsProps) => (
  <Tabs
    variant="unstyled"
    index={Math.max(
      0,
      FEED_TABS.findIndex((tab) => tab.id === feed),
    )}
    onChange={(index) => onSelect(FEED_TABS[index].id)}
  >
    <TabList
      aria-label="Choose a list"
      gap={space[3]}
      flexWrap="nowrap"
      overflowX="auto"
      maxW="100%"
    >
      {FEED_TABS.map((tab) => (
        <FeedTabButton key={tab.id}>{tab.label}</FeedTabButton>
      ))}
    </TabList>
  </Tabs>
)

export default FeedTabs

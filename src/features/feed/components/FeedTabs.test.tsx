// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { FeedTab } from '../feedQuery.logic'
import FeedTabs, { FEED_PANEL_ID, FeedPanel, feedTabId } from './FeedTabs'

const onSelect = vi.fn()

describe('FeedTabs', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    onSelect.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const render = (feed: FeedTab) =>
    act(async () =>
      root.render(
        <ChakraProvider theme={theme}>
          <FeedTabs feed={feed} onSelect={onSelect} />
          <FeedPanel feed={feed} active>
            <p>The list</p>
          </FeedPanel>
        </ChakraProvider>,
      ),
    )
  const tabs = () => Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]'))

  it('renders three tabs with Latest selected by default', async () => {
    await render('latest')

    expect(tabs().map((tab) => tab.textContent)).toEqual(['Latest', 'For you', 'Following'])
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
    ])
  })

  it.each([
    ['for-you', 1],
    ['following', 2],
  ] as const)('selects %s from the URL', async (feed, index) => {
    await render(feed)

    expect(tabs()[index].getAttribute('aria-selected')).toBe('true')
    expect(tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true')).toHaveLength(1)
  })

  it('names the tablist', async () => {
    await render('latest')

    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe(
      'Choose a list',
    )
  })

  it('points every tab at the one panel, labelled by the selected tab', async () => {
    await render('for-you')

    expect(tabs().every((tab) => tab.getAttribute('aria-controls') === FEED_PANEL_ID)).toBe(true)
    const panel = container.querySelector('[role="tabpanel"]')!
    expect(panel.id).toBe(FEED_PANEL_ID)
    expect(panel.getAttribute('aria-labelledby')).toBe(feedTabId(1))
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[1].id)
    expect(panel.textContent).toBe('The list')
    expect(container.querySelectorAll('[role="tabpanel"]')).toHaveLength(1)
  })

  it('follows the selected tab with its label', async () => {
    await render('following')

    expect(container.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe(
      tabs()[2].id,
    )
  })

  it('reports the chosen tab on click', async () => {
    await render('latest')
    await act(async () => tabs()[2].click())

    expect(onSelect).toHaveBeenCalledWith('following', 'push')
  })

  it('moves between tabs with the arrow keys (replace) and selects on arrival', async () => {
    await render('latest')
    await act(async () => {
      tabs()[0].focus()
      tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })

    expect(onSelect).toHaveBeenCalledWith('for-you', 'replace')
  })

  it('pushes for Enter on a tab, as for a click', async () => {
    await render('latest')
    await act(async () => {
      tabs()[1].focus()
      tabs()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      tabs()[1].click()
    })

    expect(onSelect).toHaveBeenLastCalledWith('for-you', 'push')
  })

  it('keeps every tab at least 44 px tall', async () => {
    await render('latest')

    const style = getComputedStyle(tabs()[0])
    expect(parseFloat(style.minHeight)).toBeGreaterThanOrEqual(44)
  })
})

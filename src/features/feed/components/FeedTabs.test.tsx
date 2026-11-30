// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { FeedTab } from '../feedQuery.logic'
import FeedTabs from './FeedTabs'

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

  it('points no tab at a panel that is not there', async () => {
    await render('latest')

    expect(tabs().every((tab) => !tab.hasAttribute('aria-controls'))).toBe(true)
  })

  it('reports the chosen tab on click', async () => {
    await render('latest')
    await act(async () => tabs()[2].click())

    expect(onSelect).toHaveBeenCalledWith('following')
  })

  it('moves between tabs with the arrow keys and selects on arrival', async () => {
    await render('latest')
    await act(async () => {
      tabs()[0].focus()
      tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })

    expect(onSelect).toHaveBeenCalledWith('for-you')
  })

  it('keeps every tab at least 44 px tall', async () => {
    await render('latest')

    const style = getComputedStyle(tabs()[0])
    expect(parseFloat(style.minHeight)).toBeGreaterThanOrEqual(44)
  })
})

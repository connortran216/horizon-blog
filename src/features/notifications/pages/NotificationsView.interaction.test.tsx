// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { NotificationItem } from '../notifications.types'
import { NotificationsView, type NotificationsViewProps } from './NotificationsPage'

const item = (id: number, patch: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  memberIds: [id],
  unreadIds: [id],
  type: 'post_comment',
  read: false,
  createdAt: '2026-12-03T08:15:00Z',
  actorCount: 1,
  actors: [{ id: 12, name: 'Minh', href: '/authors/minh-abc' }],
  post: { id: 77 + id, title: `Post ${id}`, href: `/blog/p${id}` },
  commentAnchor: '#comments',
  ...patch,
})

describe('NotificationsView wiring', () => {
  let container: HTMLDivElement
  let root: Root
  const onOpen = vi.fn()
  const onMarkAll = vi.fn()
  const onShowOlder = vi.fn()

  const render = (patch: Partial<NotificationsViewProps> = {}) =>
    act(() =>
      root.render(
        <ChakraProvider theme={theme}>
          <MemoryRouter>
            <NotificationsView
              items={[item(9), item(8, { type: 'post_published', post: null })]}
              loading={false}
              failure={null}
              waiting={false}
              onRetry={vi.fn()}
              hasMore
              loadingMore={false}
              moreFailure={null}
              onShowOlder={onShowOlder}
              onOpen={onOpen}
              onMarkAll={onMarkAll}
              markingAll={false}
              markAllFailed={false}
              canMarkAll
              announcement=""
              {...patch}
            />
          </MemoryRouter>
        </ChakraProvider>,
      ),
    )
  const button = (name: string) =>
    Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((candidate) =>
      candidate.textContent?.includes(name),
    )!

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    onOpen.mockReset()
    onMarkAll.mockReset()
    onShowOlder.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('hands the item to onOpen when its link is activated', () => {
    render()
    const link = container.querySelector<HTMLAnchorElement>('a[href="/blog/p9#comments"]')!
    act(() => link.click())

    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen.mock.calls[0][0]).toMatchObject({ id: 9 })
  })

  it('fires Mark all as read and Show older', () => {
    render()
    act(() => button('Mark all as read').click())
    act(() => button('Show older').click())

    expect(onMarkAll).toHaveBeenCalledTimes(1)
    expect(onShowOlder).toHaveBeenCalledTimes(1)
  })

  it('does not fire Mark all while it is disabled', () => {
    render({ canMarkAll: false })
    act(() => button('Mark all as read').click())

    expect(onMarkAll).not.toHaveBeenCalled()
  })

  it('moves focus to the row named by focusId, link or plain text alike', () => {
    render({ focusId: 9 })
    expect(document.activeElement?.tagName).toBe('LI')
    expect(document.activeElement?.textContent).toContain('Post 9')

    render({ focusId: 8 })
    expect(document.activeElement?.textContent).toContain('no longer available')
  })

  it('leaves focus alone when no row is named', () => {
    render()

    expect(document.activeElement).toBe(document.body)
  })
})

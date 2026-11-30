import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { NotificationItem } from '../notifications.types'
import { NotificationsView, type NotificationsViewProps } from './NotificationsPage'

const item = (id: number, patch: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  memberIds: [id],
  unreadIds: patch.read ? [] : [id],
  type: 'post_comment',
  read: false,
  createdAt: '2026-12-03T08:15:00Z',
  actorCount: 4,
  actors: [
    { id: 12, name: 'Minh', href: '/authors/minh-abc' },
    { id: 13, name: 'Lan' },
  ],
  post: { id: 77, title: 'Postgres locks', href: '/blog/abc' },
  commentAnchor: '#comments',
  ...patch,
})

const props = (patch: Partial<NotificationsViewProps> = {}): NotificationsViewProps => ({
  items: [],
  loading: false,
  failure: null,
  waiting: false,
  onRetry: vi.fn(),
  hasMore: false,
  loadingMore: false,
  moreFailure: null,
  onShowOlder: vi.fn(),
  onOpen: vi.fn(),
  onMarkAll: vi.fn(),
  markingAll: false,
  markAllFailed: false,
  canMarkAll: false,
  announcement: '',
  now: Date.parse('2026-12-03T08:20:00Z'),
  ...patch,
})

/** Markup without the emotion `<style>` blocks, so assertions read the document only. */
const render = (patch: Partial<NotificationsViewProps> = {}) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <MemoryRouter>
        <NotificationsView {...props(patch)} />
      </MemoryRouter>
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')

describe('NotificationsPage', () => {
  it('renders the heading, lead and a mounted status region', () => {
    const html = render()

    expect(html).toContain('Your account')
    expect(html).toMatch(/<h1[^>]*>Notifications<\/h1>/)
    expect(html).toContain('Updates from writers you follow and replies to your writing.')
    expect(html).toMatch(/<span role="status" aria-live="polite"[^>]*><\/span>/)
  })

  it('mounts the status region and fills it with the mark-all result', () => {
    expect(render({ announcement: 'Marked 3 as read' })).toContain('Marked 3 as read')
  })

  it('renders the loading state', () => {
    expect(render({ loading: true })).toContain('Loading your notifications')
  })

  it('renders the empty state with a way out', () => {
    const html = render()

    expect(html).toContain('When writers you follow publish, or someone replies to you')
    expect(html).toContain('href="/blog"')
    expect(html).toContain('Browse blogs')
  })

  it('renders the error state with Try again, disabled during a 429 wait', () => {
    const error = render({ failure: { kind: 'error' } })
    const limited = render({ failure: { kind: 'rate-limited', waitMs: 12_000 }, waiting: true })

    expect(error).toContain('Notifications couldn&#x27;t load.')
    expect(error).toContain('Try again')
    expect(error).not.toMatch(/<button[^>]*disabled[^>]*>Try again/)
    expect(limited).toContain('Too many requests. Try again in 12 seconds.')
    expect(limited).toMatch(/<button[^>]*disabled[^>]*>Try again/)
  })

  it('renders the list: one link per item with the post path and comments anchor', () => {
    const html = render({
      items: [
        item(9),
        item(8, { type: 'new_follower', post: null, commentAnchor: undefined, actorCount: 1 }),
      ],
    })

    expect(html).toContain('href="/blog/abc#comments"')
    expect(html).toContain('href="/authors/minh-abc"')
    expect(html).toContain('Minh and 3 others commented on </span><span')
    expect(html).toContain('>Postgres locks</span>')
    expect(html).toContain('Minh followed you')
    expect(html).toMatch(/<time datetime="2026-12-03T08:15:00Z"/i)
    expect(html).toContain('5 minutes ago')
    // Unread items say so in words as well as with a dot.
    expect(html).toContain('Unread')
    // Exactly one interactive link per item: no nested controls.
    expect(html.match(/<a /g)).toHaveLength(2)
  })

  it('shows an item whose post is gone as plain text', () => {
    const html = render({ items: [item(9, { type: 'post_published', post: null })] })

    expect(html).toContain('Minh and 3 others published </span>')
    expect(html).toContain('a blog that is no longer available</span>')
    expect(html).not.toContain('<a ')
  })

  it('does not say Unread for a read item', () => {
    expect(render({ items: [item(9, { read: true })] })).not.toContain('Unread')
  })

  it('disables Mark all only when nothing loaded is unread and the count is 0', () => {
    const disabled = render({ items: [item(9, { read: true })], canMarkAll: false })
    const enabled = render({ items: [item(9)], canMarkAll: true })
    const markAll = />Mark all as read</

    expect(disabled).toMatch(/<button[^>]*disabled[^>]*>.*Mark all as read/)
    expect(enabled).not.toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>).)*Mark all as read/)
    expect(enabled).toMatch(markAll)
  })

  it('offers Show older only when there are more, and Try again after a failure', () => {
    expect(render({ items: [item(9)] })).not.toContain('Show older')
    expect(render({ items: [item(9)], hasMore: true })).toContain('Show older')
    const failed = render({ items: [item(9)], hasMore: true, moreFailure: { kind: 'error' } })
    expect(failed).toContain('Notifications couldn&#x27;t load.')
    expect(failed).toContain('Try again')
    expect(render({ items: [item(9)], markAllFailed: true })).toContain(
      'We couldn&#x27;t mark these as read. Try again.',
    )
  })
})

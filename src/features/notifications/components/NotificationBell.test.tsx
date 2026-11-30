import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import theme from '../../../theme/horizon'
import { NotificationBellView } from './NotificationBell'

/** Markup without the emotion `<style>` blocks, whose selectors mention `type="button"` and more. */
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <MemoryRouter>{node}</MemoryRouter>
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')

describe('NotificationBell', () => {
  it('renders the bell as a link', () => {
    const html = render(<NotificationBellView count={3} />)

    expect(html).toMatch(/<a [^>]*href="\/notifications"/)
    expect(html).toContain('aria-label="Notifications, 3 unread"')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('type="button"')
  })

  it('renders 99+ for 100 and no badge for 0', () => {
    const full = render(<NotificationBellView count={100} />)
    const empty = render(<NotificationBellView count={0} />)

    expect(full).toContain('99+')
    expect(full).toContain('aria-label="Notifications, more than 99 unread"')
    expect(empty).not.toContain('data-notification-badge')
    expect(empty).toContain('aria-label="Notifications"')
  })

  it('hides the badge text from assistive technology', () => {
    const html = render(<NotificationBellView count={7} />)

    // The badge sits inside the icon wrapper that IconButton marks aria-hidden.
    expect(html).toMatch(/aria-hidden="true"[^>]*>.*data-notification-badge[^>]*>7</)
  })

  it('mounts the live region empty', () => {
    const html = render(<NotificationBellView count={3} />)

    expect(html).toMatch(/<span[^>]*role="status"[^>]*aria-live="polite"[^>]*><\/span>/)
  })

  it('fills the live region with the announcement', () => {
    const html = render(
      <NotificationBellView count={4} announcement="You have 4 unread notifications." />,
    )

    expect(html).toContain('You have 4 unread notifications.</span>')
  })

  it('is 44 px', () => {
    const html = render(<NotificationBellView count={0} />)

    // The size comes from the control recipe, which the emotion block carries; the unstripped
    // markup is the one that shows it.
    const raw = renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <NotificationBellView count={0} />
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(html).toContain('<a ')
    expect(raw).toContain('min-width:44px')
    expect(raw).toContain('min-height:44px')
  })
})

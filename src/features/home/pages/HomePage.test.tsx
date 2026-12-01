import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import type { ReactNode } from 'react'
import { AuthProvider } from '../../../context/AuthContext'
import theme from '../../../theme/horizon'
import HomePage from './HomePage'

vi.mock('../../../design-system', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../design-system')>()
  return {
    ...actual,
    Reveal: ({
      children,
      trigger,
      delay = 0,
      duration,
    }: {
      children: ReactNode
      trigger?: string
      delay?: number
      duration?: string
    }) => (
      <div data-reveal-trigger={trigger} data-reveal-delay={delay} data-reveal-duration={duration}>
        {children}
      </div>
    ),
  }
})

describe('HomePage Series placement', () => {
  it('places Series discovery after the hero', () => {
    const markup = renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <AuthProvider>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </ChakraProvider>,
    )

    const hero = markup.indexOf('Human stories, blogs, and thoughtful writing for curious readers.')
    const series = markup.indexOf('View all series')
    expect(hero).toBeGreaterThanOrEqual(0)
    expect(series).toBeGreaterThan(hero)
  })
})

describe('Home hero actions', () => {
  it('reveals the reading action on mount without waiting for the headline', () => {
    const markup = renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <AuthProvider>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </ChakraProvider>,
    )
    const doc = new JSDOM(markup).window.document
    const action = Array.from(doc.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('Explore the blog'),
    )!
    expect(action.getAttribute('href')).toBe('/blog')
    const reveal = action.closest('[data-reveal-trigger]')
    expect(reveal?.getAttribute('data-reveal-trigger')).toBe('mount')
    expect(reveal?.getAttribute('data-reveal-delay')).toBe('0')
    expect(reveal?.getAttribute('data-reveal-duration')).toBe('normal')
    expect(doc.querySelector('a[href="/register"]')?.textContent).toContain('Create an account')
    expect(doc.querySelector('a[href="#home-writing"]')).not.toBeNull()
  })
})

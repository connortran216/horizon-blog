import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import horizonTheme from '../../../theme/horizon'
import { Chip } from './Chip'

function render(element: JSX.Element): string {
  return renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <MemoryRouter>{element}</MemoryRouter>
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')
}

describe('Chip as a link', () => {
  it('renders an anchor with the href', () => {
    const markup = render(<Chip href="/tags/react">react</Chip>)

    expect(markup).toMatch(/<a [^>]*href="\/tags\/react"/)
    expect(markup).not.toContain('<button')
  })

  it('keeps a percent-encoded href untouched', () => {
    expect(render(<Chip href="/tags/a%2Fb">a/b</Chip>)).toContain('href="/tags/a%2Fb"')
  })

  it('renders no onClick handler on a link chip', () => {
    // React serialises no handlers, so the proof is the element: a plain anchor
    // with no role or aria-pressed, which keeps modified click and Enter native.
    const markup = render(<Chip href="/tags/react">react</Chip>)

    expect(markup).not.toContain('aria-pressed')
    expect(markup).not.toContain('role=')
    expect(markup).not.toContain('type="button"')
  })

  it('stays a span without an href or handler', () => {
    const markup = render(<Chip>react</Chip>)

    expect(markup).toMatch(/^<span class="[^"]*">/)
    expect(markup).not.toContain('<a ')
    expect(markup).not.toContain('<button')
  })

  it('stays a button with a handler', () => {
    expect(render(<Chip onClick={() => undefined}>react</Chip>)).toContain('<button')
  })
})

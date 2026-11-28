import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import type { User } from '../../../core'
import horizonTheme from '../../../theme/horizon'
import { WRITE_COPY } from '../write.copy'
import WritePage from './WritePage'

const authState: { user: User | null } = { user: null }

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: authState.user }),
}))

const renderPage = () =>
  renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <MemoryRouter>
        <WritePage />
      </MemoryRouter>
    </ChakraProvider>,
  )

describe('WritePage', () => {
  it('renders the three sections in order, then the AI-training line', () => {
    authState.user = null
    const markup = renderPage()
    const positions = [
      ...WRITE_COPY.sections.map((section) => section.heading),
      WRITE_COPY.aiTraining,
    ].map((text) => markup.indexOf(text))

    expect(positions.every((position) => position > -1)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it('offers Create an account and Sign in to a signed-out visitor', () => {
    authState.user = null
    const markup = renderPage()

    expect(markup).toContain('href="/register"')
    expect(markup).toContain('href="/login"')
    expect(markup).toContain(WRITE_COPY.actions.signUp)
    expect(markup).not.toContain(WRITE_COPY.actions.start)
  })

  it('offers Start writing to a signed-in visitor', () => {
    authState.user = { id: 1, username: 'reader' } as unknown as User
    const markup = renderPage()
    authState.user = null

    expect(markup).toContain('href="/blog-editor"')
    expect(markup).toContain(WRITE_COPY.actions.start)
    expect(markup).not.toContain('href="/register"')
  })

  it('has exactly one h1', () => {
    expect(renderPage().match(/<h1/g)).toHaveLength(1)
  })
})

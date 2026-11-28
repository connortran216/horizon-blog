import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import type { User } from '../../../core'
import horizonTheme from '../../../theme/horizon'
import { WRITE_COPY } from '../write.copy'
import WritePage from './WritePage'

vi.mock('../../../design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../design-system')>()),
  ActionLink: ({ to, state, children }: { to: string; state?: unknown; children: unknown }) => (
    <a href={to} data-state={JSON.stringify(state ?? null)}>
      {children as string}
    </a>
  ),
}))

const writer = {
  id: 1,
  username: 'writer',
  authorization: { role: 'author', permissions: ['content:manage:own'] },
} as unknown as User
const reader = {
  id: 2,
  username: 'reader',
  authorization: { role: 'member', permissions: ['profile:manage:self'] },
} as unknown as User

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

  it('sends both sign-up and sign-in back to the editor afterwards', () => {
    authState.user = null
    const markup = renderPage()
    const editorState = 'data-state="{&quot;from&quot;:&quot;/blog-editor&quot;}"'

    expect(markup).toContain(`href="/register" ${editorState}`)
    expect(markup).toContain(`href="/login" ${editorState}`)
  })

  it('offers Start writing to a signed-in writer', () => {
    authState.user = writer
    const markup = renderPage()
    authState.user = null

    expect(markup).toContain('href="/blog-editor"')
    expect(markup).toContain(WRITE_COPY.actions.start)
    expect(markup).not.toContain('href="/register"')
  })

  it('offers no action to a signed-in user without the write permission', () => {
    authState.user = reader
    const markup = renderPage()
    authState.user = null

    expect(markup).toContain(WRITE_COPY.headline)
    expect(markup).not.toContain('href="/blog-editor"')
    expect(markup).not.toContain(WRITE_COPY.actions.start)
    expect(markup).not.toContain('href="/register"')
    expect(markup).not.toContain('href="/login"')
  })

  it('has exactly one h1', () => {
    expect(renderPage().match(/<h1/g)).toHaveLength(1)
  })
})

// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { horizonTheme } from '../../../../theme/horizon'
import type { EmbedDialogController } from '../useEmbedDialog'
import { EmbedLinkForm, statusMessage } from './EmbedLinkDialog'

const controller = (overrides: Partial<EmbedDialogController> = {}): EmbedDialogController =>
  ({
    value: '',
    phase: 'idle',
    classification: { kind: 'empty' },
    card: null,
    error: null,
    fieldError: null,
    waiting: false,
    canInsertPlainLink: false,
    setValue: vi.fn(),
    requestPreview: vi.fn(),
    insertVideo: vi.fn(),
    insertCard: vi.fn(),
    insertPlainLink: vi.fn(),
    close: vi.fn(),
    ...overrides,
  }) as EmbedDialogController

const wrap = (value: EmbedDialogController) => (
  <ChakraProvider theme={horizonTheme}>
    <EmbedLinkForm controller={value} />
  </ChakraProvider>
)

describe('EmbedLinkForm', () => {
  it('renders the field and hint', () => {
    const markup = renderToStaticMarkup(wrap(controller()))

    expect(markup).toContain('Link')
    expect(markup).toContain('A YouTube video becomes a player. Other links become a preview card.')
    expect(markup).toContain('placeholder="https://"')
  })

  it('mounts the status region empty', () => {
    const markup = renderToStaticMarkup(wrap(controller()))

    expect(markup).toContain('role="status"')
    expect(markup).toContain('aria-live="polite"')
    expect(markup).toContain('<div role="status" aria-live="polite"></div>')
  })

  it('announces the error and never renders markup from a card title', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    await act(async () =>
      root.render(
        wrap(
          controller({
            phase: 'card',
            value: 'https://dev.to/a',
            card: {
              url: 'https://dev.to/a',
              title: '<img src=x onerror=alert(1)>',
              site_name: 'DEV',
            },
          }),
        ),
      ),
    )

    const cardLink = container.querySelector('a.horizon-link-card')
    expect(cardLink?.getAttribute('href')).toBe('https://dev.to/a')
    expect(cardLink?.querySelector('img')).toBeNull()
    expect(container.querySelector('[onerror]')).toBeNull()
    expect(cardLink?.textContent).toContain('<img src=x onerror=alert(1)>')
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Preview ready')

    act(() => root.unmount())
    container.remove()
  })

  it('words each state for the status region', () => {
    expect(statusMessage(controller({ phase: 'loading' }))).toBe('Loading preview')
    expect(
      statusMessage(
        controller({
          phase: 'youtube',
          classification: { kind: 'youtube', id: 'dQw4w9WgXcQ', start: 90 },
        }),
      ),
    ).toBe('YouTube video dQw4w9WgXcQ, starting at 1:30')
    expect(
      statusMessage(
        controller({
          phase: 'error',
          error: { kind: 'unavailable', message: 'No preview is available for this link.' },
        }),
      ),
    ).toBe('No preview is available for this link.')
  })
})

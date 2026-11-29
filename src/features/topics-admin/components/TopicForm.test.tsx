// @vitest-environment jsdom

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import TopicForm from './TopicForm'

describe('TopicForm', () => {
  let container: HTMLDivElement
  let root: Root
  const onSubmit = vi.fn()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    onSubmit.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const mount = async (
    serverError: { field: 'name' | 'slug' | 'description' | 'form'; message: string } | null = null,
  ) => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <ChakraProvider theme={theme}>
            <TopicForm
              mode="create"
              isSaving={false}
              serverError={serverError}
              onSubmit={onSubmit}
            />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
  }

  const field = (label: string) =>
    Array.from(container.querySelectorAll('label')).find((element) =>
      element.textContent?.startsWith(label),
    )?.control as HTMLInputElement | HTMLTextAreaElement

  const type = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set
    await act(async () => {
      setter?.call(element, value)
      element.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  const submit = () =>
    act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

  it('marks an invalid field and links its error', async () => {
    await mount()
    await submit()

    const name = field('Name')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    const describedBy = name.getAttribute('aria-describedby') ?? ''
    const messages = describedBy.split(' ').map((id) => document.getElementById(id)?.textContent)
    expect(messages).toContain('Enter a name.')
    expect(document.activeElement).toBe(name)
    expect(field('Description').getAttribute('aria-invalid')).toBe('true')
  })

  it('marks Name and Description as required, and the optional Address not', async () => {
    await mount()
    for (const label of ['Name', 'Description']) {
      expect(field(label).getAttribute('aria-required')).toBe('true')
      expect(field(label).labels?.[0].textContent).toContain('(required)')
    }
    expect(field('Address').getAttribute('aria-required')).toBeNull()
    expect(field('Address').labels?.[0].textContent).not.toContain('(required)')
  })

  it('keeps the typed values after a failed submit', async () => {
    onSubmit.mockResolvedValue(false)
    await mount()
    await type(field('Name'), '  Data ')
    await type(field('Description'), 'About data.')
    await type(field('Address'), 'data-eng')
    await submit()

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Data',
      description: 'About data.',
      slug: 'data-eng',
    })
    expect(field('Name').value).toBe('  Data ')
    expect(field('Description').value).toBe('About data.')
    expect(field('Address').value).toBe('data-eng')
  })

  it('clears the fields after the server accepts the topic', async () => {
    onSubmit.mockResolvedValue(true)
    await mount()
    await type(field('Name'), 'Data')
    await type(field('Description'), 'About data.')
    await submit()

    expect(field('Name').value).toBe('')
    expect(field('Description').value).toBe('')
  })

  it('shows a server error under its field and focuses it', async () => {
    await mount({ field: 'name', message: 'A topic with this name or address already exists.' })
    expect(container.textContent).toContain('A topic with this name or address already exists.')
    expect(field('Name').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field('Name'))
  })
})

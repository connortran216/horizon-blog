// @vitest-environment jsdom

/**
 * The real page with the real hook. Only the network boundary (`apiService`)
 * is replaced, so these tests see what an admin would: which control is busy,
 * which panel is open, where focus is and what was sent.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiService, ApiError } from '../../../core/services/api.service'
import { controlSizing } from '../../../design-system/components/actions/control.logic'
import theme from '../../../theme/horizon'
import type { AdminTopic } from '../topics-admin.types'
import TopicAdminPage from './TopicAdminPage'

const make = (id: number, name: string, extra: Partial<AdminTopic> = {}): AdminTopic => ({
  id,
  slug: name.toLowerCase(),
  name,
  description: `${name} description`,
  hidden: false,
  post_count: 2,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  ...extra,
})

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

const deferred = <T,>(): Deferred<T> => {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const saved = (topic: AdminTopic) => ({ data: topic, message: 'ok' })

describe('the topic admin page, real hook', () => {
  let container: HTMLDivElement
  let root: Root
  let get: ReturnType<typeof vi.spyOn>
  let post: ReturnType<typeof vi.spyOn>
  let patch: ReturnType<typeof vi.spyOn>

  const AI = make(1, 'AI')
  const DESIGN = make(2, 'Design')

  const mount = async (topics: AdminTopic[]) => {
    get.mockResolvedValue({ data: topics })
    await act(async () =>
      root.render(
        <MemoryRouter>
          <ChakraProvider theme={theme}>
            <TopicAdminPage />
          </ChakraProvider>
        </MemoryRouter>,
      ),
    )
  }

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
        }) as unknown as MediaQueryList,
    )
    get = vi.spyOn(apiService, 'get')
    post = vi.spyOn(apiService, 'post')
    patch = vi.spyOn(apiService, 'patch')
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // A busy button also carries its visually hidden loading label in its text.
  const matches = (element: HTMLElement, name: string) => {
    const label = element.getAttribute('aria-label')
    return label !== null ? label === name : (element.textContent ?? '').trim().startsWith(name)
  }
  const confirmHeading = () =>
    Array.from(container.querySelectorAll('h2')).find((h) =>
      /^Hide .+\?$|^Hide /.test(h.textContent ?? ''),
    ) ?? null
  const button = (name: string): HTMLButtonElement => {
    const found = Array.from(container.querySelectorAll('button')).find((element) =>
      matches(element, name),
    )
    if (!found) throw new Error(`no button named "${name}"`)
    return found as HTMLButtonElement
  }
  const hasButton = (name: string) =>
    Array.from(container.querySelectorAll('button')).some((element) => matches(element, name))
  const click = async (element: HTMLElement) => {
    await act(async () => element.click())
  }
  const input = (label: string): HTMLInputElement | HTMLTextAreaElement => {
    const labelElement = Array.from(container.querySelectorAll('label')).find((element) =>
      element.textContent?.startsWith(label),
    )
    const target = labelElement && document.getElementById(labelElement.htmlFor)
    if (!target) throw new Error(`no field "${label}"`)
    return target as HTMLInputElement
  }
  const type = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const proto =
      element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
    await act(async () => {
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value)
      element.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const submit = async (element: HTMLElement) => {
    await act(async () => {
      element.closest('form')?.requestSubmit()
    })
  }
  const text = () => container.textContent ?? ''

  describe('pending state per target and operation (item 1)', () => {
    it('keeps Add disabled and sends one POST while a Show elsewhere is in flight', async () => {
      await mount([AI, make(3, 'Product', { hidden: true })])
      const create = deferred<unknown>()
      const toggle = deferred<unknown>()
      post.mockReturnValue(create.promise)
      patch.mockReturnValue(toggle.promise)

      await type(input('Name'), 'Data')
      await type(input('Description'), 'About data')
      await submit(button('Add topic'))
      expect(post).toHaveBeenCalledTimes(1)
      expect(button('Adding...').getAttribute('aria-busy')).toBe('true')

      await click(button('Show Product'))
      expect(patch).toHaveBeenCalledTimes(1)
      // The Show did not free the Add button, and a second submit sends nothing.
      expect(button('Adding...').getAttribute('aria-busy')).toBe('true')
      await click(button('Adding...'))
      await submit(button('Adding...'))
      expect(post).toHaveBeenCalledTimes(1)

      await act(async () => {
        toggle.resolve(saved(make(3, 'Product')))
        create.resolve(saved(make(9, 'Data')))
      })
    })

    it('clears only its own busy state when one of two rows finishes', async () => {
      await mount([AI, make(2, 'Design', { hidden: true }), make(3, 'Product', { hidden: true })])
      const a = deferred<unknown>()
      const b = deferred<unknown>()
      patch.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)

      await click(button('Show Design'))
      await click(button('Show Product'))
      expect(button('Show Design').getAttribute('aria-busy')).toBe('true')
      expect(button('Show Product').getAttribute('aria-busy')).toBe('true')

      await act(async () => a.resolve(saved(make(2, 'Design'))))
      expect(button('Hide Design').getAttribute('aria-busy')).toBeNull()
      expect(button('Show Product').getAttribute('aria-busy')).toBe('true')

      await act(async () => b.resolve(saved(make(3, 'Product'))))
    })

    it('sends one PATCH for a double click on the same Show', async () => {
      await mount([AI, make(2, 'Design', { hidden: true })])
      patch.mockReturnValue(deferred<unknown>().promise)
      await act(async () => {
        button('Show Design').click()
        button('Show Design').click()
      })
      expect(patch).toHaveBeenCalledTimes(1)
    })

    it('sends one PATCH for a double click on the confirmed Hide', async () => {
      await mount([AI, DESIGN])
      patch.mockReturnValue(deferred<unknown>().promise)
      await click(button('Hide AI'))
      await act(async () => {
        button('Hide AI').click()
        button('Hide AI').click()
      })
      expect(patch).toHaveBeenCalledTimes(1)
    })
  })

  describe('a finished request never closes another topic panel (item 2)', () => {
    it('keeps Design open, typed and focused when the AI save resolves', async () => {
      await mount([AI, DESIGN])
      const save = deferred<unknown>()
      patch.mockReturnValue(save.promise)

      await click(button('Edit AI'))
      await type(input('Name'), 'AI and ML')
      await submit(button('Save changes'))
      expect(patch).toHaveBeenCalledTimes(1)

      await click(button('Edit Design'))
      const name = input('Name') as HTMLInputElement
      await type(name, 'Design systems')
      await act(async () => name.focus())

      await act(async () => save.resolve(saved(make(1, 'AI and ML'))))

      expect(text()).toContain('Edit Design')
      expect((input('Name') as HTMLInputElement).value).toBe('Design systems')
      expect(document.activeElement).toBe(input('Name'))
    })

    it('keeps Design open, typed and focused when the AI hide resolves', async () => {
      await mount([AI, DESIGN])
      const hide = deferred<unknown>()
      patch.mockReturnValue(hide.promise)

      await click(button('Hide AI'))
      await click(button('Hide AI'))
      await click(button('Edit Design'))
      const name = input('Name') as HTMLInputElement
      await type(name, 'Design systems')
      await act(async () => name.focus())

      await act(async () => hide.resolve(saved(make(1, 'AI', { hidden: true }))))

      expect(text()).toContain('Edit Design')
      expect((input('Name') as HTMLInputElement).value).toBe('Design systems')
      expect(document.activeElement).toBe(input('Name'))
    })
  })

  describe('busy state and errors sit on the control that caused them (item 3)', () => {
    it('marks Save busy during an edit save, not the row Hide button or its live text', async () => {
      await mount([AI])
      patch.mockReturnValue(deferred<unknown>().promise)
      await click(button('Edit AI'))
      await type(input('Name'), 'AI and ML')
      await submit(button('Save changes'))

      expect(button('Saving...').getAttribute('aria-busy')).toBe('true')
      expect(button('Hide AI').getAttribute('aria-busy')).toBeNull()
      expect(text()).not.toContain('Hiding AI')
    })

    it('marks Hide busy during a toggle, not the edit Save button', async () => {
      await mount([AI, DESIGN])
      patch.mockReturnValue(deferred<unknown>().promise)
      await click(button('Edit Design'))
      await click(button('Hide AI'))
      await click(button('Hide AI'))

      expect(text()).toContain('Hiding AI')
      expect(container.querySelector('form [aria-busy="true"]')).toBeNull()
    })

    it('renders a failed Show beside its row, not inside the open edit form', async () => {
      await mount([AI, make(2, 'Design', { hidden: true })])
      patch.mockRejectedValue(new ApiError('HTTP 500', 500))
      await click(button('Edit Design'))
      await click(button('Show Design'))

      const message = 'The change could not be saved. Try again.'
      expect(text()).toContain(message)
      expect(container.querySelector('form')?.textContent).not.toContain(message)
      expect(
        container.querySelector('table, [role="table"], [role="list"]')?.textContent,
      ).toContain(message)
    })
  })

  describe('touch targets (item 4)', () => {
    it('gives the row actions the 44px control size', async () => {
      await mount([AI])
      const expected = controlSizing('md').minH
      for (const name of ['Edit AI', 'Hide AI']) {
        expect(getComputedStyle(button(name)).minHeight).toBe(expected)
      }
    })
  })

  describe('reloading in place (item 6)', () => {
    it('keeps the form and typed input, and shows the list error inline with a retry', async () => {
      await mount([AI])
      patch.mockRejectedValue(new ApiError('Topic not found', 404))
      await type(input('Name'), 'Typed in the add form')
      await click(button('Edit AI'))
      await type(input('Name'), 'AI and ML')
      await submit(button('Save changes'))

      const reload = deferred<unknown>()
      get.mockReturnValueOnce(reload.promise)
      const addName = Array.from(container.querySelectorAll('input')).find(
        (element) => element.value === 'Typed in the add form',
      )
      await click(button('Reload topics'))

      // In flight: the page is still there, with a busy indicator.
      expect(addName?.isConnected).toBe(true)
      expect(container.querySelector('[role="status"]')?.textContent).toBeDefined()
      expect(text()).toContain('Loading topics')
      expect(text()).toContain('All topics')

      await act(async () => reload.reject(new ApiError('HTTP 500', 500)))

      expect(addName?.isConnected).toBe(true)
      expect(addName?.value).toBe('Typed in the add form')
      expect(text()).toContain('All topics')
      expect(text()).toContain('We could not reload the topics.')
      expect(hasButton('Try to reload the topics again')).toBe(true)

      get.mockResolvedValueOnce({ data: [AI, DESIGN] })
      await click(button('Try to reload the topics again'))
      expect(text()).not.toContain('We could not reload the topics.')
      expect(text()).toContain('Design')
      expect(addName?.value).toBe('Typed in the add form')
    })
  })

  describe('request bodies and focus (item 7)', () => {
    const focused = () => document.activeElement
    const heading = (value: string) =>
      Array.from(container.querySelectorAll('h2')).find((h) => h.textContent === value)

    it('edit shows the slug as text with no slug input, sends only changed keys, focuses Edit', async () => {
      await mount([AI])
      patch.mockResolvedValue(saved(make(1, 'AI', { description: 'New text' })))
      await click(button('Edit AI'))
      expect(focused()).toBe(heading('Edit AI'))
      expect(text()).toContain('Address: /topics/ai')
      const editForm = container.querySelector('form') as HTMLFormElement
      expect(
        Array.from(editForm.querySelectorAll('label')).map((l) => l.textContent?.split('*')[0]),
      ).toEqual(['Name', 'Description'])

      await type(input('Description'), 'New text')
      await submit(button('Save changes'))
      expect(patch).toHaveBeenCalledWith('/admin/topics/1', { description: 'New text' })
      expect(focused()).toBe(button('Edit AI'))
    })

    it('cancelling an edit returns focus to its Edit button', async () => {
      await mount([AI])
      await click(button('Edit AI'))
      await click(button('Cancel'))
      expect(focused()).toBe(button('Edit AI'))
    })

    it('hide asks first, lands on the named heading, and confirm sends {hidden:true}', async () => {
      await mount([AI])
      patch.mockResolvedValue(saved(make(1, 'AI', { hidden: true })))
      await click(button('Hide AI'))
      expect(patch).not.toHaveBeenCalled()
      expect(confirmHeading()?.textContent).toContain('Hide AI')
      expect(focused()).toBe(confirmHeading())

      await click(button('Hide AI'))
      expect(patch).toHaveBeenCalledWith('/admin/topics/1', { hidden: true })
      expect(focused()).toBe(button('Show AI'))
    })

    it('Escape cancels the hide confirmation and returns focus to the Hide button', async () => {
      await mount([AI])
      await click(button('Hide AI'))
      await act(async () => {
        focusedElement().dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        )
      })
      expect(patch).not.toHaveBeenCalled()
      expect(confirmHeading()).toBeNull()
      expect(focused()).toBe(button('Hide AI'))
    })

    it('Show sends {hidden:false} with no confirmation', async () => {
      await mount([make(1, 'AI', { hidden: true })])
      patch.mockResolvedValue(saved(make(1, 'AI')))
      await click(button('Show AI'))
      expect(patch).toHaveBeenCalledWith('/admin/topics/1', { hidden: false })
      expect(confirmHeading()).toBeNull()
    })

    it('a successful add moves focus to the notice and omits an empty slug', async () => {
      await mount([AI])
      post.mockResolvedValue(saved(make(9, 'Data')))
      await type(input('Name'), 'Data')
      await type(input('Description'), 'About data')
      await submit(button('Add topic'))
      expect(post).toHaveBeenCalledWith('/admin/topics', {
        name: 'Data',
        description: 'About data',
      })
      expect(focused()?.textContent).toBe('Topic added.')
    })

    const focusedElement = () => document.activeElement as HTMLElement
  })

  describe('notices (item 8)', () => {
    it('keeps the live region mounted and clears the notice when another action starts', async () => {
      await mount([AI, make(2, 'Design', { hidden: true })])
      const region = () => container.querySelector('[role="status"][aria-live="polite"]')
      expect(region()).not.toBeNull()
      expect(region()?.hasAttribute('hidden')).toBe(false)
      const before = region()

      patch.mockResolvedValueOnce(saved(make(2, 'Design')))
      await click(button('Show Design'))
      expect(region()).toBe(before)
      expect(region()?.textContent).toContain('Design is visible again.')

      await click(button('Edit AI'))
      expect(region()).toBe(before)
      expect(region()?.textContent).toBe('')
    })
  })
})

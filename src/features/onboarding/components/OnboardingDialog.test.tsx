// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChakraProvider } from '@chakra-ui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import theme from '../../../theme/horizon'
import type { OnboardingFlow } from '../useOnboardingFlow'
import OnboardingDialog from './OnboardingDialog'

const flowWith = (overrides: Partial<OnboardingFlow> = {}): OnboardingFlow => ({
  step: 0,
  stepCount: 3,
  name: 'Ada Lovelace',
  bio: 'Notes on engines.',
  setName: vi.fn(),
  setBio: vi.fn(),
  avatarSrc: undefined,
  avatarError: undefined,
  isUploadingAvatar: false,
  uploadAvatar: vi.fn(),
  topics: {
    status: 'ready',
    topics: [
      { slug: 'ai', name: 'AI' },
      { slug: 'quiet-topic', name: 'Quiet topic with no posts' },
    ],
  },
  retryTopics: vi.fn(),
  selectedSlugs: ['ai'],
  toggleTopic: vi.fn(),
  maxTopics: 10,
  language: 'both',
  setLanguage: vi.fn(),
  theme: 'light',
  setTheme: vi.fn(),
  saving: false,
  error: null,
  fieldErrors: {},
  next: vi.fn(),
  skipStep: vi.fn(),
  back: vi.fn(),
  finish: vi.fn(),
  skipAll: vi.fn(),
  ...overrides,
})

let root: Root
let container: HTMLDivElement

const render = (flow: OnboardingFlow) =>
  act(() =>
    root.render(
      <ChakraProvider theme={theme}>
        <OnboardingDialog isOpen flow={flow} />
      </ChakraProvider>,
    ),
  )

// The modal renders into a portal on the body, outside the container.
const button = (label: string) =>
  Array.from(dialog().querySelectorAll('button')).find((item) => item.textContent === label)!
const named = (label: string) =>
  dialog().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('OnboardingDialog', () => {
  it('renders step 1 with name, bio and avatar', () => {
    render(flowWith())

    const text = dialog().textContent
    expect(text).toContain('Welcome to Horizon')
    expect(dialog().querySelector<HTMLInputElement>('input[autocomplete="name"]')?.value).toBe(
      'Ada Lovelace',
    )
    expect(dialog().querySelector('textarea')?.value).toBe('Notes on engines.')
    expect(dialog().querySelector('input[type="file"]')).not.toBeNull()
    expect(text).toContain('Skip for now')
    expect(named('Continue')).not.toBeNull()
    expect(named('Back')).toBeNull()
  })

  it('lists every visible topic including ones without posts', () => {
    render(flowWith({ step: 1 }))

    const labels = Array.from(dialog().querySelectorAll('input[type="checkbox"]')).map(
      (input) => input.closest('label')?.textContent,
    )
    expect(labels).toEqual(['AI', 'Quiet topic with no posts'])
    expect(dialog().textContent).toContain('Language order')
    expect(dialog().querySelectorAll('input[type="radio"]')).toHaveLength(3)
  })

  it('disables unchecked topics at the cap', () => {
    render(
      flowWith({
        step: 1,
        maxTopics: 1,
        selectedSlugs: ['ai'],
      }),
    )

    const boxes = Array.from(dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    expect(boxes.map((box) => box.disabled)).toEqual([false, true])
  })

  it('shows the topics error with Try again and keeps the language choice usable', () => {
    const flow = flowWith({ step: 1, topics: { status: 'error', topics: [] } })
    render(flow)

    expect(dialog().textContent).toContain("Topics couldn't load.")
    const retry = Array.from(dialog().querySelectorAll('button')).find(
      (button) => button.textContent === 'Try again',
    )!
    act(() => retry.click())
    expect(flow.retryTopics).toHaveBeenCalled()
    const radios = Array.from(dialog().querySelectorAll<HTMLInputElement>('input[type="radio"]'))
    expect(radios.some((radio) => radio.disabled)).toBe(false)
    expect(named('Continue')).not.toBeNull()
  })

  it('keeps Continue enabled on step 2 while topics load', () => {
    render(flowWith({ step: 1, topics: { status: 'loading', topics: [] } }))

    expect(named('Continue')?.disabled).toBe(false)
  })

  it('shows Try again above the list when a reload fails and topics are still shown', () => {
    const flow = flowWith({
      step: 1,
      topics: { status: 'error', topics: [{ slug: 'ai', name: 'AI' }] },
    })
    render(flow)

    expect(dialog().querySelectorAll('input[type="checkbox"]')).toHaveLength(1)
    act(() => button('Try again').click())
    expect(flow.retryTopics).toHaveBeenCalled()
  })

  it('puts focus on the step heading when it opens', () => {
    render(flowWith())

    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement?.textContent).toBe('Welcome to Horizon')
  })

  it('moves focus to the name field when the step is rejected', () => {
    render(flowWith())
    render(flowWith({ fieldErrors: { name: 'Your name needs at least 3 characters.' } }))

    expect(document.activeElement?.getAttribute('autocomplete')).toBe('name')
  })

  it('offers Light and Dark on step 3 with Finish', () => {
    render(flowWith({ step: 2 }))

    expect(dialog().textContent).toContain('Pick a look')
    expect(dialog().textContent).toContain('Light')
    expect(dialog().textContent).toContain('Dark')
    expect(named('Finish')).not.toBeNull()
    expect(named('Continue')).toBeNull()
  })

  it('pages with the chevrons and marks the current step', () => {
    const flow = flowWith({ step: 1 })
    render(flow)

    act(() => named('Back')!.click())
    act(() => named('Continue')!.click())
    expect(flow.back).toHaveBeenCalledTimes(1)
    expect(flow.next).toHaveBeenCalledTimes(1)
    const marks = Array.from(dialog().querySelectorAll('[data-step-mark]')).map((mark) =>
      mark.getAttribute('data-step-mark'),
    )
    expect(marks).toEqual(['other', 'current', 'other'])
  })

  it('leaves the whole flow from the small text under the marks', () => {
    const flow = flowWith()
    render(flow)

    act(() => button('Skip for now').click())
    expect(flow.skipAll).toHaveBeenCalled()
  })

  it('names the close button Skip onboarding and skips when it is used', () => {
    const flow = flowWith()
    render(flow)

    const close = dialog().querySelector<HTMLButtonElement>('button[aria-label="Skip onboarding"]')!
    act(() => close.click())
    expect(flow.skipAll).toHaveBeenCalled()
  })

  it('announces the step in a mounted status region', () => {
    render(flowWith())
    expect(dialog().querySelector('[role="status"]')?.textContent).toBe('Step 1 of 3')

    render(flowWith({ step: 1 }))
    expect(dialog().querySelector('[role="status"]')?.textContent).toBe('Step 2 of 3')
  })

  it('shows a save error in an alert above the buttons', () => {
    render(flowWith({ error: 'Too many changes at once. Try again in a moment.' }))

    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe(
      'Too many changes at once. Try again in a moment.',
    )
  })
})

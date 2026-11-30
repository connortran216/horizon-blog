import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import horizonTheme from '../../../../theme/horizon'
import type { useSuggestions } from '../useSuggestions'
import { AiSuggestionsPanelView } from './AiSuggestionsPanel'

type Model = ReturnType<typeof useSuggestions>

const model = (overrides: Partial<Model> = {}): Model => ({
  phase: 'idle',
  hasResults: false,
  answers: 0,
  error: undefined,
  unavailable: false,
  waiting: false,
  existing: [],
  fresh: [],
  addedTags: [],
  description: '',
  descriptionAdded: false,
  savingKey: null,
  saveError: undefined,
  acceptsWaiting: false,
  staleNotice: false,
  status: '',
  ask: vi.fn(),
  addTag: vi.fn(),
  undoTag: vi.fn(),
  addDescription: vi.fn(),
  undoDescription: vi.fn(),
  ...overrides,
})

/** The markup without Chakra's inlined global stylesheet. */
const render = (overrides: Partial<Model> = {}, isSubmitting = false) =>
  renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <AiSuggestionsPanelView model={model(overrides)} isSubmitting={isSubmitting} />
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')

const results: Partial<Model> = {
  phase: 'results',
  hasResults: true,
  answers: 1,
  existing: ['concurrency'],
  fresh: ['pools', 'latency'],
  description: 'How to size a worker pool.',
}

describe('AiSuggestionsPanelView', () => {
  it('shows the data note before any request, tied to the button', () => {
    const markup = render()

    expect(markup).toContain('Suggestions')
    expect(markup).toContain('Get tag and description ideas for this draft.')
    expect(markup).toContain('sent to OpenRouter')
    expect(markup).toContain('up to 4,000 characters')
    expect(markup).toContain('Nothing changes until you add one.')
    expect(markup).toContain('Suggest tags and a description')
    expect(markup).toMatch(/<p[^>]*id="ai-suggestions-note"/)
    expect(markup).toMatch(/<button[^>]*aria-describedby="ai-suggestions-note"/)
    expect(markup).not.toContain('Suggestions ready')
    expect(markup).not.toContain('No suggestions this time.')
  })

  it('renders existing and new tags in separate labelled lists with a New marker', () => {
    const markup = render(results)

    expect(markup).toContain('Suggestions ready')
    expect(markup).toContain('Tags already on Horizon')
    expect(markup).toContain('New tags')
    expect(markup).toContain('aria-label="Tags already on Horizon"')
    expect(markup).toContain('aria-label="New tags"')
    expect(markup.match(/<ul/g)).toHaveLength(2)
    expect(markup.match(/>New</g)).toHaveLength(2)
    expect(markup).toContain('aria-label="Add tag concurrency"')
    expect(markup).toContain('aria-label="Add tag pools"')
    expect(markup).toContain('Suggest again')
  })

  it('renders an added tag with the word Added and an Undo that names the tag', () => {
    const markup = render({ ...results, addedTags: ['pools'] })

    expect(markup).toContain('>Added<')
    expect(markup).toContain('aria-label="Undo adding tag pools"')
    expect(markup).toContain('aria-label="Add tag latency"')
  })

  it('renders the description as text, not markdown', () => {
    const markup = render({ ...results, description: 'How to size a worker pool.' })

    expect(markup).toContain('Suggested description')
    expect(markup).toContain('How to size a worker pool.')
    expect(markup).toContain('Add as first paragraph')
    expect(render({ ...results, descriptionAdded: true })).toContain('Added as the first paragraph')
    expect(render({ ...results, descriptionAdded: true })).toContain('Undo adding the description')
  })

  it('renders hostile model output as inert text', () => {
    const markup = render({
      ...results,
      existing: ['<img src=x onerror=alert(1)>'],
      fresh: ['[x](javascript:alert(1))'],
      description: '<img src=x onerror=alert(1)> [x](javascript:alert(2))',
    })

    expect(markup).not.toMatch(/<img/i)
    expect(markup).not.toMatch(/<a[\s>]/i)
    expect(markup).not.toMatch(/<script/i)
    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(markup).toContain('[x](javascript:alert(2))')
  })

  it('renders the unavailable line after 503, with no button, alert or retry', () => {
    const markup = render({ unavailable: true, phase: 'error' })

    expect(markup).toContain('AI suggestions aren&#x27;t available right now.')
    expect(markup).not.toContain('<button')
    expect(markup).not.toContain('role="alert"')
    expect(markup).not.toContain('Try again')
    expect(markup).not.toContain('OpenRouter')
    expect(markup).toMatch(/role="status"/)
  })

  it('renders Try again after 502 and after a network failure', () => {
    for (const kind of ['retry', 'offline'] as const) {
      const markup = render({
        phase: 'error',
        error: { kind, message: kind === 'retry' ? "Couldn't get suggestions." : 'offline text' },
      })

      expect(markup).toContain('Try again')
      expect(markup).toContain(kind === 'retry' ? 'Couldn&#x27;t get suggestions.' : 'offline text')
    }
  })

  it('shows the wait for a 429 and disables the request while it runs', () => {
    const markup = render({
      phase: 'error',
      waiting: true,
      error: { kind: 'rate-limited', message: 'Try again in 20 seconds.', waitMs: 20_000 },
    })

    expect(markup).toContain('Try again in 20 seconds.')
    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Suggest tags and a description/)
    expect(markup).not.toMatch(/>Try again</)
  })

  it('keeps the button for 503 busy and shows the shortly state', () => {
    const markup = render({
      phase: 'error',
      waiting: true,
      error: { kind: 'busy', message: 'AI suggestions are busy, try again shortly.', waitMs: 5000 },
    })

    expect(markup).toContain('AI suggestions are busy, try again shortly.')
    expect(markup).toContain('Suggest tags and a description')
    expect(markup).not.toContain('role="alert"')
  })

  it('says so when 422, 403 and an empty answer have nothing to offer', () => {
    expect(
      render({
        phase: 'error',
        error: { kind: 'empty-post', message: 'Add a title or some content first.' },
      }),
    ).toContain('Add a title or some content first.')
    expect(render({ phase: 'results', hasResults: true, answers: 1 })).toContain(
      'No suggestions this time.',
    )
  })

  it('tells the writer when a save failed or the reload did', () => {
    expect(render({ ...results, saveError: "Couldn't save that change. Try again." })).toContain(
      'Couldn&#x27;t save that change. Try again.',
    )
    expect(render({ ...results, staleNotice: true })).toContain(
      'Saved. Reload the page to see the latest version.',
    )
  })

  it('mounts the status region empty and fills it with the announcement', () => {
    expect(render()).toMatch(/<p[^>]*role="status"[^>]*aria-live="polite"[^>]*><\/p>/)
    expect(render({ status: 'Added tag pools.' })).toContain('Added tag pools.')
  })

  it('disables the other items while one save runs', () => {
    const markup = render({ ...results, savingKey: 'tag:pools' })

    expect(markup).toMatch(
      /<button[^>]*aria-label="Add tag latency"[^>]*aria-disabled="true"|<button[^>]*aria-disabled="true"[^>]*aria-label="Add tag latency"/,
    )
    expect(markup).toContain('aria-busy="true"')
  })

  it('marks the accept controls unavailable while the page submits or a re-ask loads', () => {
    const attr =
      /aria-label="Add tag latency"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Add tag latency"/

    expect(render(results, true)).toMatch(attr)
    expect(render({ ...results, phase: 'loading' })).toMatch(attr)
    expect(render({ ...results, acceptsWaiting: true })).toMatch(attr)
    expect(render(results)).not.toMatch(attr)
    const again = /<button[^>]*aria-disabled="true"[^>]*>Suggest again/
    expect(render(results, true)).toMatch(again)
    expect(render(results)).not.toMatch(again)
  })

  it('keeps aria-disabled on a button that is loading its own save', () => {
    const markup = render({ ...results, savingKey: 'tag:pools' })

    expect(markup).toMatch(
      /<button[^>]*aria-label="Add tag pools"[^>]*aria-disabled="true"|<button[^>]*aria-disabled="true"[^>]*aria-label="Add tag pools"/,
    )
  })
})

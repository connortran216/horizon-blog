import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import horizonTheme from '../../../theme/horizon'
import { CoverPickerView, coverStatusText, type CoverPickerViewProps } from './CoverPicker'

const base: CoverPickerViewProps = {
  candidates: [
    { mediaId: 4, index: 1, caption: 'The harbour', stale: false },
    { mediaId: 5, index: 2, stale: false },
  ],
  value: null,
  thumbs: { status: 'ready', sources: {} },
  hasExternal: false,
  saving: false,
  blocked: false,
  status: 'idle',
  onChoose: vi.fn(),
}

/** The markup without Chakra's inlined global stylesheet, which mentions `type="radio"` itself. */
const render = (props: Partial<CoverPickerViewProps> = {}) =>
  renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <CoverPickerView {...base} {...props} />
    </ChakraProvider>,
  ).replace(/<style[\s\S]*?<\/style>/g, '')

describe('CoverPickerView', () => {
  it('renders First image (default) and one labelled option per candidate', () => {
    const markup = render()

    expect(markup).toContain('Cover image')
    expect(markup).toContain('role="radiogroup"')
    expect(markup).toContain('First image (default)')
    expect(markup).toContain('Image 1')
    expect(markup).toContain('Image 2')
    expect(markup).toContain('The harbour')
    expect(markup.match(/type="radio"/g)).toHaveLength(3)
    expect(markup).toContain('The reading page still opens with your first image.')
  })

  it('checks the default option when no cover is chosen and the chosen one otherwise', () => {
    const checkedValues = (markup: string) =>
      (markup.match(/<input[^>]*>/g) ?? [])
        .filter((input) => input.includes('checked=""'))
        .map((input) => /value="([^"]*)"/.exec(input)?.[1])

    expect(checkedValues(render({ value: null }))).toEqual([''])
    expect(checkedValues(render({ value: 5 }))).toEqual(['5'])
  })

  it('marks a stale cover with text', () => {
    const markup = render({
      candidates: [{ mediaId: 9, index: 0, stale: true }, ...base.candidates],
      value: 9,
    })

    expect(markup).toContain('Current cover')
    expect(markup).toContain('No longer in the post')
  })

  it('shows the hint when there is nothing to choose', () => {
    const markup = render({ candidates: [], hasExternal: true })

    expect(markup).toContain('Add an image to the post to choose a cover.')
    expect(markup).toContain('Images linked from other sites')
    expect(markup).not.toContain('type="radio"')
  })

  it('keeps the thumbnails decorative and labels every option with text', () => {
    const markup = render({
      thumbs: {
        status: 'ready',
        sources: { '4': { id: '4', url: 'https://cdn.example.com/a.png', variants: [] } },
      },
    })

    expect(markup).toContain('<img')
    expect(markup).toContain('alt=""')
    expect(markup).not.toContain('cover option')
  })

  it('mounts the status region empty and fills it with the state', () => {
    expect(render()).toMatch(
      /role="status"[^>]*aria-live="polite"[^>]*><\/p>|aria-live="polite"[^>]*role="status"[^>]*><\/p>/,
    )
    expect(coverStatusText('saving')).toBe('Saving the cover')
    expect(coverStatusText('saved')).toBe('Cover saved.')
    expect(coverStatusText('error', { kind: 'failed', message: 'Cover could not be saved.' })).toBe(
      'Cover could not be saved.',
    )
    expect(render({ saving: true, status: 'saving' })).toContain('Saving the cover')
  })

  it('disables the options while saving or waiting', () => {
    expect(render({ saving: true, status: 'saving' })).toContain('disabled=""')
    expect(render({ blocked: true })).toContain('disabled=""')
    expect(render()).not.toContain('disabled=""')
  })
})

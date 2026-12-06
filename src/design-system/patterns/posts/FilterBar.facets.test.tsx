import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import { FilterBar } from './FilterBar'
import { emptyFilterState, type FilterFacet } from './discovery.logic'

const topic: FilterFacet = {
  id: 'topic',
  label: 'Filter by topic',
  value: '',
  options: [
    { value: '', label: 'Any topic' },
    { value: 'engineering', label: 'Engineering' },
  ],
}
const language: FilterFacet = {
  id: 'language',
  label: 'Filter by language',
  value: '',
  options: [
    { value: '', label: 'Any language' },
    { value: 'en', label: 'English only' },
    { value: 'vi', label: 'Vietnamese only' },
  ],
}

const render = (props: Partial<React.ComponentProps<typeof FilterBar>> = {}) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <FilterBar
            state={emptyFilterState}
            tags={[]}
            onQueryChange={() => undefined}
            onToggleTag={() => undefined}
            onRemoveTag={() => undefined}
            onClearQuery={() => undefined}
            onClearAll={() => undefined}
            sortOptions={[
              { value: 'latest', label: 'Latest' },
              { value: 'most_read', label: 'Most read' },
            ]}
            sortValue="latest"
            {...props}
          />
        </MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

const labelled = (doc: Document, text: string) => {
  const label = Array.from(doc.querySelectorAll('label')).find((node) => node.textContent === text)
  return label ? doc.getElementById(label.getAttribute('for')!) : null
}

describe('FilterBar facets', () => {
  it('renders a labelled select per facet', () => {
    const doc = render({ facets: [topic, language] })

    for (const [name, options] of [
      ['Filter by topic', ['Any topic', 'Engineering']],
      ['Filter by language', ['Any language', 'English only', 'Vietnamese only']],
      ['Sort blogs', ['Latest', 'Most read']],
    ] as const) {
      const select = labelled(doc, name)
      expect(select?.tagName).toBe('SELECT')
      expect(Array.from(select!.querySelectorAll('option')).map((o) => o.textContent)).toEqual(
        options,
      )
    }
  })

  it('keeps the sort behind the Filters door, and the door quiet until it counts', () => {
    const closed = render({ facets: [topic] })
    const panel = closed.getElementById(
      closed.querySelector('button[aria-controls]')!.getAttribute('aria-controls')!,
    )!

    expect(panel.hasAttribute('hidden')).toBe(true)
    expect(panel.contains(labelled(closed, 'Sort blogs'))).toBe(true)
    expect(closed.querySelector('button[aria-controls]')!.textContent).toBe('Filters')

    const counting = render({
      facets: [{ ...topic, value: 'engineering', chipLabel: 'Topic: Engineering' }],
    })
    expect(counting.querySelector('button[aria-controls]')!.textContent).toBe('Filters · 1')
  })

  it('selects the facet value', () => {
    const doc = render({ facets: [{ ...language, value: 'vi' }] })

    expect((labelled(doc, 'Filter by language') as HTMLSelectElement).value).toBe('vi')
  })

  it('replaces the sort select with a sentence when the order cannot be changed', () => {
    const doc = render({ facets: [topic], sortDisabledHint: 'Sorted by relevance' })

    expect(labelled(doc, 'Sort blogs')).toBeFalsy()
    expect(doc.querySelector('[data-sort-note]')?.textContent).toBe('Sorted by relevance')
    // The facet selects stay usable while sorting is not.
    expect(labelled(doc, 'Filter by topic')!.hasAttribute('disabled')).toBe(false)
  })

  it('keeps the sort select enabled without a hint', () => {
    const sort = labelled(render({ facets: [topic] }), 'Sort blogs')!

    expect(sort.hasAttribute('disabled')).toBe(false)
  })

  it('renders a remove button for an active facet', () => {
    const doc = render({
      facets: [
        {
          ...topic,
          value: 'engineering',
          chipLabel: 'Topic: Engineering',
          removeLabel: 'Remove the Engineering topic filter',
        },
        language,
      ],
    })

    expect(doc.body.textContent).toContain('Topic: Engineering')
    expect(
      doc.querySelector('button[aria-label="Remove the Engineering topic filter"]'),
    ).not.toBeNull()
    expect(doc.body.textContent).toContain('Clear all filters')
    expect(doc.querySelectorAll('button[aria-label^="Remove the"]')).toHaveLength(1)
  })

  it('draws no chip or Clear all for facets at their default', () => {
    const doc = render({ facets: [topic, language] })

    expect(doc.body.textContent).not.toContain('Active filters')
    expect(doc.body.textContent).not.toContain('Clear all filters')
  })
})

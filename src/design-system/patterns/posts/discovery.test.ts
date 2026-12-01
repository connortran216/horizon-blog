import { describe, expect, it } from 'vitest'

import { fullMotionPolicy, reducedMotionPolicy } from '../../motion'
import {
  activeFilterChips,
  clearAllFilters,
  clearQuery,
  emptyFilterState,
  filterBarStatus,
  filterResultSummary,
  hasActiveFilters,
  isFacetActive,
  movePagedRegionIntoView,
  noResultsNextAction,
  pageButtonLabel,
  paginationModel,
  pagingMovesReader,
  pagingScrollBehavior,
  removeFilterTag,
  toggleTag,
  type FilterFacet,
  type PagedRegionElement,
} from './discovery.logic'

describe('filter state', () => {
  it('starts with nothing selected', () => {
    expect(hasActiveFilters(emptyFilterState)).toBe(false)
  })

  it('treats a whitespace query as no query', () => {
    expect(hasActiveFilters({ query: '   ', selectedTags: [] })).toBe(false)
  })

  it('adds and removes a tag without reordering the others', () => {
    const withTwo = toggleTag(toggleTag(emptyFilterState, 'python'), 'kafka')

    expect(withTwo.selectedTags).toEqual(['python', 'kafka'])
    expect(toggleTag(withTwo, 'python').selectedTags).toEqual(['kafka'])
  })

  it('ignores a blank tag', () => {
    expect(toggleTag(emptyFilterState, '  ')).toBe(emptyFilterState)
  })

  it('clears one filter at a time and all of them at once', () => {
    const state = { query: 'dns', selectedTags: ['python', 'kafka'] }

    expect(clearQuery(state).selectedTags).toEqual(['python', 'kafka'])
    expect(removeFilterTag(state, 'python').selectedTags).toEqual(['kafka'])
    expect(clearAllFilters()).toEqual(emptyFilterState)
  })
})

describe('activeFilterChips', () => {
  it('puts the search term first, because it is the strongest filter', () => {
    const chips = activeFilterChips({ query: 'dns', selectedTags: ['python'] })

    expect(chips.map((chip) => chip.kind)).toEqual(['query', 'tag'])
  })

  it('names what each remove button removes, never a bare x', () => {
    const chips = activeFilterChips({ query: 'dns', selectedTags: ['python'] })

    expect(chips[0].removeLabel).toBe('Clear the search for dns')
    expect(chips[1].removeLabel).toBe('Remove the python tag filter')
  })

  it('is empty when nothing is filtering', () => {
    expect(activeFilterChips(emptyFilterState)).toEqual([])
  })
})

describe('filterBarStatus', () => {
  it('shows loading even when the previous attempt failed', () => {
    expect(filterBarStatus({ isLoading: true, error: 'boom', tagCount: 0 })).toBe('loading')
  })

  it('shows the failure once the retry is no longer in flight', () => {
    expect(filterBarStatus({ error: 'boom', tagCount: 0 })).toBe('error')
  })

  it('separates a loaded-but-empty tag list from a loaded one', () => {
    expect(filterBarStatus({ tagCount: 0 })).toBe('empty')
    expect(filterBarStatus({ tagCount: 3 })).toBe('ready')
  })
})

describe('filterResultSummary', () => {
  it('quotes the search term in the count', () => {
    expect(filterResultSummary({ query: 'dns', selectedTags: [] }, 13)).toBe('13 blogs for “dns”')
  })

  it('pluralises the count', () => {
    expect(filterResultSummary(emptyFilterState, 1)).toBe('1 blog')
  })

  it('says nothing while loading, rather than showing a stale count', () => {
    expect(filterResultSummary(emptyFilterState, 13, true)).toBeNull()
  })

  it('leaves the zero case to an empty state that names the next action', () => {
    expect(filterResultSummary(emptyFilterState, 0)).toBeNull()
    expect(noResultsNextAction({ query: 'dns', selectedTags: [] })).toContain('clear')
    expect(noResultsNextAction(emptyFilterState)).toContain('published')
  })
})

describe('tag wording', () => {
  it('asks to clear the filters when nothing matched', () => {
    expect(noResultsNextAction({ query: 'dns', selectedTags: [] })).toBe(
      'Try a broader phrase, or clear the filters.',
    )
    expect(noResultsNextAction({ query: '', selectedTags: ['python'] })).not.toMatch(/topic/i)
  })
})

describe('paginationModel', () => {
  it('clamps a page number that arrived from an edited query string', () => {
    expect(paginationModel({ page: 0, pageSize: 6, totalItems: 30 }).page).toBe(1)
    expect(paginationModel({ page: 999, pageSize: 6, totalItems: 30 }).page).toBe(5)
    expect(paginationModel({ page: Number.NaN, pageSize: 6, totalItems: 30 }).page).toBe(1)
  })

  it('never reports fewer than one page, even with no results', () => {
    const model = paginationModel({ page: 1, pageSize: 6, totalItems: 0 })

    expect(model.totalPages).toBe(1)
    expect(model.isEmpty).toBe(true)
    expect(model.srSummary).toBe('No blogs to page through')
  })

  it('survives a nonsense page size', () => {
    expect(paginationModel({ page: 1, pageSize: 0, totalItems: 3 }).totalPages).toBe(3)
  })

  it('knows where the ends are', () => {
    const first = paginationModel({ page: 1, pageSize: 10, totalItems: 45 })
    const last = paginationModel({ page: 5, pageSize: 10, totalItems: 45 })

    expect(first.hasPrevious).toBe(false)
    expect(first.hasNext).toBe(true)
    expect(first.previousPage).toBe(1)
    expect(last.hasNext).toBe(false)
    expect(last.nextPage).toBe(5)
  })

  it('shows every page while they fit', () => {
    const model = paginationModel({ page: 2, pageSize: 10, totalItems: 45, maxPageButtons: 7 })

    expect(model.entries.map((entry) => (entry.kind === 'page' ? entry.page : '…'))).toEqual([
      1, 2, 3, 4, 5,
    ])
  })

  it('keeps the first and last page one press away once gaps appear', () => {
    const model = paginationModel({ page: 10, pageSize: 10, totalItems: 200, maxPageButtons: 7 })
    const shown = model.entries.map((entry) => (entry.kind === 'page' ? entry.page : '…'))

    expect(shown[0]).toBe(1)
    expect(shown[shown.length - 1]).toBe(20)
    expect(shown).toContain('…')
    expect(shown).toContain(10)
  })

  it('never emits a gap that stands in for a single page', () => {
    const model = paginationModel({ page: 2, pageSize: 10, totalItems: 200, maxPageButtons: 7 })
    const shown = model.entries.map((entry) => (entry.kind === 'page' ? entry.page : '…'))

    expect(shown.slice(0, 2)).toEqual([1, 2])
  })

  it('marks exactly one entry as current', () => {
    const model = paginationModel({ page: 3, pageSize: 10, totalItems: 200 })
    const current = model.entries.filter((entry) => entry.kind === 'page' && entry.isCurrent)

    expect(current).toHaveLength(1)
  })

  it('shows the reader where they are in words', () => {
    const model = paginationModel({ page: 2, pageSize: 6, totalItems: 61 })

    expect(model.rangeLabel).toBe('Page 2 of 11')
    expect(model.srSummary).toBe('Showing 7 to 12 of 61 blogs')
  })

  it('caps the last item at the total on a short final page', () => {
    expect(paginationModel({ page: 11, pageSize: 6, totalItems: 61 }).srSummary).toBe(
      'Showing 61 to 61 of 61 blogs',
    )
  })

  it('names what is being paged when the list is not blogs', () => {
    const noun = { one: 'Series', many: 'Series' }

    expect(
      paginationModel({ page: 1, pageSize: 9, totalItems: 20, itemNoun: noun }).srSummary,
    ).toBe('Showing 1 to 9 of 20 Series')
    expect(paginationModel({ page: 1, pageSize: 9, totalItems: 1, itemNoun: noun }).srSummary).toBe(
      'Showing 1 to 1 of 1 Series',
    )
    expect(paginationModel({ page: 1, pageSize: 9, totalItems: 0, itemNoun: noun }).srSummary).toBe(
      'No Series to page through',
    )
  })
})

describe('pageButtonLabel', () => {
  it('turns a bare number into a destination', () => {
    expect(pageButtonLabel(2, false)).toBe('Go to page 2')
    expect(pageButtonLabel(2, true)).toBe('Page 2, current page')
  })
})

/**
 * `uix.4`. Changing page on `/blog` used to leave the scroll position untouched,
 * so a reader landed mid-list on a page they had not seen, and a keyboard reader
 * was still on the "Next" button underneath it. These are the decisions that
 * move them, kept out of the component so they can be proved without a DOM.
 */
describe('moving the reader to the new page', () => {
  const spyElement = () => {
    const calls: string[] = []
    const attributes = new Map<string, string>()
    const element: PagedRegionElement & {
      readonly calls: string[]
      readonly scrolls: unknown[]
      readonly focuses: unknown[]
    } = {
      calls,
      scrolls: [],
      focuses: [],
      style: { scrollMarginBlockStart: '' },
      hasAttribute: (name) => attributes.has(name),
      setAttribute: (name, value) => {
        calls.push(`setAttribute:${name}=${value}`)
        attributes.set(name, value)
      },
      scrollIntoView: (options) => {
        calls.push('scrollIntoView')
        element.scrolls.push(options)
      },
      focus: (options) => {
        calls.push('focus')
        element.focuses.push(options)
      },
    }

    return element
  }

  it('only moves when the page actually changed', () => {
    expect(pagingMovesReader(1, 2)).toBe(true)
    expect(pagingMovesReader(3, 3)).toBe(false)
    expect(pagingMovesReader(Number.NaN, 2)).toBe(false)
  })

  it('stops the travel under reduced motion without stopping the move', () => {
    expect(pagingScrollBehavior(fullMotionPolicy)).toBe('smooth')
    expect(pagingScrollBehavior(reducedMotionPolicy)).toBe('auto')
  })

  it('scrolls the region to the top and then gives it focus', () => {
    const element = spyElement()

    expect(movePagedRegionIntoView(element, { behavior: 'smooth', scrollMargin: '64px' })).toBe(
      true,
    )
    expect(element.calls).toEqual(['setAttribute:tabindex=-1', 'scrollIntoView', 'focus'])
    expect(element.scrolls[0]).toEqual({ block: 'start', behavior: 'smooth' })
    // Otherwise the browser's own focus scroll races the smooth one and parks
    // the region under the floating header.
    expect(element.focuses[0]).toEqual({ preventScroll: true })
    expect(element.style.scrollMarginBlockStart).toBe('64px')
  })

  it('leaves a region that is already focusable with the tabindex it has', () => {
    const element = spyElement()
    element.setAttribute('tabindex', '0')

    movePagedRegionIntoView(element, { behavior: 'auto', scrollMargin: '64px' })

    expect(element.calls.filter((call) => call.startsWith('setAttribute:tabindex'))).toEqual([
      'setAttribute:tabindex=0',
    ])
  })

  it('does nothing, and says so, when the region is not mounted', () => {
    expect(movePagedRegionIntoView(null, { behavior: 'auto', scrollMargin: '64px' })).toBe(false)
  })
})

describe('filter facets', () => {
  const topic: FilterFacet = {
    id: 'topic',
    label: 'Filter by topic',
    value: 'engineering',
    options: [
      { value: '', label: 'Any topic' },
      { value: 'engineering', label: 'Engineering' },
    ],
    chipLabel: 'Topic: Engineering',
    removeLabel: 'Remove the Engineering topic filter',
  }
  const language: FilterFacet = {
    id: 'language',
    label: 'Filter by language',
    value: 'vi',
    options: [
      { value: '', label: 'Any language' },
      { value: 'vi', label: 'Vietnamese only' },
    ],
  }
  const state = { query: 'dns', selectedTags: ['python'] }

  it('lists facet chips after the query and tags', () => {
    expect(
      activeFilterChips(state, [topic, language]).map((chip) => [chip.kind, chip.label]),
    ).toEqual([
      ['query', 'Search: dns'],
      ['tag', '#python'],
      ['facet', 'Topic: Engineering'],
      ['facet', 'Vietnamese only'],
    ])
    expect(activeFilterChips(state, [topic])[2].value).toBe('topic')
  })

  it('names the facet remove button', () => {
    const [chip] = activeFilterChips(emptyFilterState, [topic])
    const [fallback] = activeFilterChips(emptyFilterState, [language])

    expect(chip.removeLabel).toBe('Remove the Engineering topic filter')
    expect(fallback.removeLabel).toBe('Remove the Vietnamese only filter')
  })

  it('ignores a facet at its default', () => {
    const idle = { ...topic, value: '' }

    expect(activeFilterChips(emptyFilterState, [idle])).toEqual([])
    expect(hasActiveFilters(emptyFilterState, [idle])).toBe(false)
    expect(hasActiveFilters(emptyFilterState, [topic])).toBe(true)
    expect(isFacetActive({ ...topic, options: [] })).toBe(false)
  })

  it('asks to clear the filters when a facet is active', () => {
    expect(noResultsNextAction(emptyFilterState, [topic])).toBe(
      'Try a broader phrase, or clear the filters.',
    )
    expect(noResultsNextAction(emptyFilterState, [{ ...topic, value: '' }])).toContain('published')
  })
})

/**
 * Horizon Design System v2 - discovery controls.
 *
 * One row - search and a "Filters" door - and behind the door the sort, the
 * selects and the tag chips that order and narrow the list. Every filter is controlled, so a page can
 * drive it from a query string and a back button lands the reader on the
 * filters they left; whether the panel is open is the only thing held here.
 *
 * The active-filter row is not decoration. A reader who has scrolled past the
 * tag chips has no other way to find out why the results look thin, and a
 * remove button labelled "x" tells a screen-reader user nothing about which
 * filter it removes - so every chip's remove control carries the filter's own
 * words. `discovery.logic.ts` builds those labels.
 */

import { forwardRef, useId, useState, type ChangeEvent, type ReactNode } from 'react'
import { Box, type BoxProps } from '@chakra-ui/react'
import { FiSliders, FiX } from 'react-icons/fi'

import { componentTokens, space } from '../../../theme/tokens'
import { Button, IconButton } from '../../components/actions'
import { ErrorState, RetryAction, Skeleton } from '../../components/feedback'
import { Field, SearchField, Select } from '../../components/forms'
import { Chip } from '../../components/status'
import { Eyebrow, Text } from '../../components/typography'
import {
  activeFilterChips,
  filterBarStatus,
  hasActiveFilters,
  type FilterFacet,
  type FilterState,
  type FilterTag,
} from './discovery.logic'

export interface FilterSortOption {
  readonly value: string
  readonly label: string
}

export interface FilterBarProps extends Omit<BoxProps, 'onChange' | 'children'> {
  state: FilterState
  /** The tags offered as chips. Usually the most-used tags. */
  tags: readonly FilterTag[]
  isLoading?: boolean
  /** Why the tag list could not be loaded. The chips are replaced, not hidden. */
  error?: string | null
  onRetry?: () => void
  onQueryChange: (query: string) => void
  onToggleTag: (tag: string) => void
  onRemoveTag: (tag: string) => void
  onClearQuery: () => void
  onClearAll: () => void
  /** Omit to hide the search field entirely - an author archive, for instance. */
  searchLabel?: string
  searchPlaceholder?: string
  sortOptions?: readonly FilterSortOption[]
  sortValue?: string
  onSortChange?: (value: string) => void
  /**
   * Why the sort cannot be changed right now. When set, this sentence stands where the sort select
   * would be.
   */
  sortDisabledHint?: string
  /** Selects that narrow the list - Topic, Language - drawn beside the sort select, in the panel. */
  facets?: readonly FilterFacet[]
  onFacetChange?: (id: string, value: string) => void
  /** Called from a facet's active chip. */
  onRemoveFacet?: (id: string) => void
  /** The result count line, when the page has one. */
  summary?: ReactNode
  /** Whether the panel behind "Filters" starts open. It is the bar's only state. */
  defaultFiltersOpen?: boolean
}

const SKELETON_CHIP_COUNT = 4

export const FilterBar = forwardRef<HTMLElement, FilterBarProps>(function FilterBar(
  {
    state,
    tags,
    isLoading = false,
    error = null,
    onRetry,
    onQueryChange,
    onToggleTag,
    onRemoveTag,
    onClearQuery,
    onClearAll,
    searchLabel = 'Search blogs',
    searchPlaceholder = 'Search a question, a tag, an idea',
    sortOptions,
    sortValue,
    onSortChange,
    sortDisabledHint,
    facets = [],
    onFacetChange,
    onRemoveFacet,
    summary,
    defaultFiltersOpen = false,
    ...rest
  },
  ref,
) {
  const status = filterBarStatus({ isLoading, error, tagCount: tags.length })
  /*
   * The query is not repeated as a chip: it is in the field, with its own clear
   * button, and in the result summary. The chips are for what cannot be seen
   * while the filters are closed.
   */
  const chips = activeFilterChips(state, facets).filter((chip) => chip.kind !== 'query')
  const narrowingCount = chips.length
  const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen)
  const panelId = useId()
  const showClearAll = hasActiveFilters(state, facets)
  const showSort = sortOptions !== undefined && sortOptions.length > 0

  return (
    <Box
      ref={ref}
      /*
       * `role="search"` rather than the `search` element: React 18's JSX types
       * have no intrinsic for it, and a landmark that has to be cast into place
       * is a landmark waiting to be removed by the next refactor.
       */
      role="search"
      aria-label="Filter blogs"
      display="flex"
      flexDirection="column"
      gap={space[4]}
      {...rest}
    >
      {/*
        One row: what to look for, and the door to everything that orders and
        narrows it. Those controls stay behind the door, so the list is not
        pushed down the page by controls most visits never use.
      */}
      <Box display="flex" flexWrap="wrap" gap={space[3]} alignItems="center">
        <Box flex="1 1 260px" minW={0}>
          <SearchField
            label={searchLabel}
            placeholder={searchPlaceholder}
            value={state.query}
            onChange={(event: ChangeEvent<HTMLInputElement>) => onQueryChange(event.target.value)}
            onClear={onClearQuery}
          />
        </Box>

        {/*
          Quiet until it has something to say: with no filter in force and the
          panel shut it wears the field's own border, so the search stays the
          row's subject. It takes the accent once it is open or counting.
        */}
        <Button
          tone="secondary"
          {...(narrowingCount === 0 && !filtersOpen
            ? {
                borderColor: componentTokens.field.border,
                color: 'text.primary',
                fontWeight: 'medium',
              }
            : {})}
          leftIcon={<FiSliders aria-hidden="true" />}
          aria-expanded={filtersOpen}
          aria-controls={panelId}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          {narrowingCount > 0 ? `Filters · ${narrowingCount}` : 'Filters'}
        </Button>
      </Box>

      <Box id={panelId} hidden={!filtersOpen}>
        <Box
          display="flex"
          flexDirection="column"
          gap={space[4]}
          p={space[4]}
          borderWidth="1px"
          borderColor="border.subtle"
          borderRadius="card"
          bg="bg.surface"
        >
          {showSort || facets.length > 0 ? (
            <Box display="flex" flexWrap="wrap" gap={space[3]}>
              {showSort ? (
                sortDisabledHint !== undefined ? (
                  /* A sort that cannot be changed is a sentence, not a greyed-out control. */
                  <Text as="p" recipe="metadata" alignSelf="center" data-sort-note="">
                    {sortDisabledHint}
                  </Text>
                ) : (
                  <Box flex="1 1 200px" maxW={{ md: '260px' }} minW={0}>
                    <Field label="Sort blogs" labelHidden>
                      <Select
                        value={sortValue}
                        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                          onSortChange?.(event.target.value)
                        }
                      >
                        {sortOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </Box>
                )
              ) : null}
              {facets.map((facet) => (
                <Box key={facet.id} flex="1 1 200px" maxW={{ md: '260px' }} minW={0}>
                  <Field label={facet.label} labelHidden>
                    <Select
                      value={facet.value}
                      onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                        onFacetChange?.(facet.id, event.target.value)
                      }
                    >
                      {facet.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </Box>
              ))}
            </Box>
          ) : null}

          <Box display="flex" flexDirection="column" gap={space[2]}>
            <Eyebrow as="p">Tags</Eyebrow>

            {status === 'error' ? (
              <ErrorState failedAction="load the tag list" align="start">
                {onRetry ? (
                  <RetryAction failedAction="load the tag list" onRetry={onRetry} />
                ) : null}
              </ErrorState>
            ) : null}

            {status === 'loading' ? (
              <Box display="flex" flexWrap="wrap" gap={space[2]}>
                {Array.from({ length: SKELETON_CHIP_COUNT }, (_, index) => (
                  <Skeleton
                    key={`tag-skeleton-${index}`}
                    shape={{ shape: 'block', height: 8, width: '88px' }}
                    label={index === 0 ? 'the tag list' : undefined}
                  />
                ))}
              </Box>
            ) : null}

            {status === 'ready' ? (
              <Box display="flex" flexWrap="wrap" gap={space[2]}>
                {tags.map((tag) => (
                  <Chip
                    key={tag.id}
                    isSelected={state.selectedTags.includes(tag.name)}
                    onClick={() => onToggleTag(tag.name)}
                  >
                    {tag.name}
                  </Chip>
                ))}
              </Box>
            ) : null}
          </Box>
        </Box>
      </Box>

      {chips.length > 0 ? (
        <Box display="flex" flexWrap="wrap" gap={space[2]} alignItems="center">
          <Eyebrow as="p">Active filters</Eyebrow>
          {chips.map((chip) => (
            <Box key={chip.key} display="inline-flex" alignItems="center" gap={space[1]}>
              <Chip>{chip.label}</Chip>
              <IconButton
                label={chip.removeLabel}
                icon={<FiX />}
                size="sm"
                onClick={() => {
                  if (chip.kind === 'facet') onRemoveFacet?.(chip.value)
                  else onRemoveTag(chip.value)
                }}
              />
            </Box>
          ))}
          {showClearAll ? (
            <Button tone="link" size="sm" onClick={onClearAll}>
              Clear all filters
            </Button>
          ) : null}
        </Box>
      ) : null}

      {summary}
    </Box>
  )
})

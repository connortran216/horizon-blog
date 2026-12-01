import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import { FilterBar } from './FilterBar'
import { emptyFilterState } from './discovery.logic'

const render = (props: { isLoading?: boolean; error?: string | null } = {}) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <FilterBar
            state={emptyFilterState}
            tags={
              props.isLoading || props.error ? [] : [{ id: 'python', name: 'python', count: 3 }]
            }
            isLoading={props.isLoading}
            error={props.error}
            onRetry={() => undefined}
            onQueryChange={() => undefined}
            onToggleTag={() => undefined}
            onRemoveTag={() => undefined}
            onClearQuery={() => undefined}
            onClearAll={() => undefined}
          />
        </MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

describe('FilterBar copy', () => {
  it('labels the chips Tags', () => {
    const doc = render()

    expect(Array.from(doc.querySelectorAll('p')).some((node) => node.textContent === 'Tags')).toBe(
      true,
    )
    expect(doc.body.textContent).not.toMatch(/topic/i)
  })

  it('names the tag list when it loads or fails', () => {
    const loading = render({ isLoading: true })
    expect(loading.querySelector('[aria-label="the tag list"]')).not.toBeNull()

    const failed = render({ error: 'boom' })
    expect(failed.body.textContent).toContain('We could not load the tag list.')
    expect(failed.body.textContent).toContain('Try to load the tag list again')
    expect(failed.body.textContent).not.toMatch(/topic/i)
  })
})

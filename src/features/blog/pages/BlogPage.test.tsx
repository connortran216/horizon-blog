import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import BlogPage from './BlogPage'
import BlogFilterToolbar from '../components/BlogFilterToolbar'

const renderPage = (path: string) =>
  renderToStaticMarkup(
    <ChakraProvider theme={theme}>
      <MemoryRouter initialEntries={[path]}>
        <BlogPage />
      </MemoryRouter>
    </ChakraProvider>,
  )

describe('BlogPage Series placement', () => {
  it('shows the compact shelf only on the unfiltered first page', () => {
    expect(renderPage('/blog')).toContain('View all series')
    expect(renderPage('/blog?q=database')).not.toContain('View all series')
    expect(renderPage('/blog?tags=postgresql')).not.toContain('View all series')
    expect(renderPage('/blog?page=2')).not.toContain('View all series')
  })
})

describe('BlogPage topic chips', () => {
  const renderToolbar = (activeTags: string[]) =>
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter initialEntries={['/blog']}>
          <BlogFilterToolbar
            popularTags={[
              { id: 1, name: 'networking', usage_count: 12 },
              { id: 2, name: 'python', usage_count: 9 },
            ]}
            activeTags={activeTags}
            searchInput=""
            onSearchChange={() => undefined}
            loading={false}
            onToggleTag={() => undefined}
            onClearQuery={() => undefined}
            onRemoveTag={() => undefined}
            onClearAll={() => undefined}
          />
        </MemoryRouter>
      </ChakraProvider>,
    )

  it('topic chips still toggle the filter in place and are buttons', () => {
    const doc = new JSDOM(
      renderToolbar(['python']).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
    ).window.document
    const chip = (name: string) =>
      Array.from(doc.querySelectorAll('button')).find((el) => el.textContent?.includes(name))

    expect(chip('networking')?.getAttribute('aria-pressed')).toBe('false')
    expect(chip('python')?.getAttribute('aria-pressed')).toBe('true')
    expect(doc.querySelector('a[href^="/tags/"]')).toBeNull()
    for (const anchor of Array.from(doc.querySelectorAll('a'))) {
      expect(anchor.textContent).not.toContain('networking')
    }
  })
})

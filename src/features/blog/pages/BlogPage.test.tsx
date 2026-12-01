import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it, vi } from 'vitest'
import theme from '../../../theme/horizon'
import type { TopicLink } from '../../topics/topics.presentation'
import BlogPage from './BlogPage'
import BlogFilterToolbar from '../components/BlogFilterToolbar'

/* The page asks who is signed in for the feed tabs; these tests are about the archive, as a guest. */
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ status: 'unauthenticated' }),
}))

const topicLinks = vi.hoisted(() => ({ current: [] as TopicLink[] }))

vi.mock('../../topics/usePublicTopics', () => ({
  usePublicTopics: () => topicLinks.current,
  usePublicTopicsState: () => ({ topics: topicLinks.current, settled: true }),
}))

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

describe('BlogPage topic row', () => {
  it('renders topic links between the hero and the filters', () => {
    topicLinks.current = [
      { slug: 'engineering', name: 'Engineering', count: 12, href: '/topics/engineering' },
      { slug: 'ai', name: 'AI', count: 3, href: '/topics/ai' },
    ]
    try {
      const markup = renderPage('/blog')
      const hero = markup.indexOf('<h1')
      const row = markup.indexOf('href="/topics/engineering"')
      const filters = markup.indexOf('placeholder="Search blogs and')

      expect(hero).toBeGreaterThan(-1)
      expect(row).toBeGreaterThan(hero)
      expect(filters).toBeGreaterThan(row)
      expect(markup).toContain('aria-label="Browse by topic"')
      expect(markup).toContain('href="/topics/ai"')
    } finally {
      topicLinks.current = []
    }
  })

  it('renders no topic row without topics', () => {
    const markup = renderPage('/blog')

    expect(markup).not.toContain('Browse by topic')
    expect(markup).not.toContain('/topics/')
  })
})

describe('BlogPage tag chips', () => {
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

  it('tag chips still toggle the filter in place and are buttons', () => {
    const doc = new JSDOM(renderToolbar(['python']).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''))
      .window.document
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

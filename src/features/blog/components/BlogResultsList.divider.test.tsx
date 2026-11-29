import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'

import type { BlogPostSummary } from '../../../core'
import theme from '../../../theme/horizon'
import type { LanguageDividerPlacement } from '../languageDivider.logic'
import BlogResultsList from './BlogResultsList'

const post = (id: number, language: 'en' | 'vi' | null): BlogPostSummary => ({
  id: String(id),
  title: `Post number ${id}`,
  excerpt: `Excerpt ${id}`,
  author: { id: 7, username: 'Sample Author' },
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-02T00:00:00Z',
  readingTime: 4,
  tags: [],
  featuredImage: undefined,
  status: 'published',
  slug: String(id),
  language,
})

const posts = [post(1, 'vi'), post(2, 'vi'), post(3, 'vi'), post(4, 'en'), post(5, 'en')]

const render = (languageDivider?: LanguageDividerPlacement) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>
          <BlogResultsList
            posts={posts}
            total={5}
            page={1}
            pageSize={10}
            loading={false}
            error={null}
            onRetry={() => undefined}
            onPageChange={() => undefined}
            heading="Blogs worth reading next"
            eyebrow="Latest blogs"
            emptyState={null}
            languageDivider={languageDivider}
          />
        </MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

/** Ids of the result cards and the divider, in document order. */
const sequence = (doc: Document) =>
  Array.from(
    doc.querySelectorAll('[data-blog-result], [data-language-divider]'),
  ).map((node) =>
    node.hasAttribute('data-language-divider') ? 'divider' : node.getAttribute('data-blog-result'),
  )

describe('BlogResultsList language divider', () => {
  it('renders no divider without a placement', () => {
    const doc = render()

    expect(doc.querySelector('[data-language-divider]')).toBeNull()
    expect(doc.querySelector('[data-language-notice]')).toBeNull()
    expect(sequence(doc)).toEqual(['1', '2', '3', '4', '5'])
  })

  it('renders the notice above the results', () => {
    const doc = render({ kind: 'notice', language: 'en' })
    const notice = doc.querySelector('[data-language-notice]')!

    expect(notice.textContent).toBe('No blogs in English yet, so every language is shown.')
    expect(notice.getAttribute('role')).toBe('status')
    expect(doc.querySelector('[data-language-divider]')).toBeNull()
    expect(notice.compareDocumentPosition(doc.querySelector('[data-blog-result]')!) & 4).toBe(4)
  })

  it('renders the divider before the featured story', () => {
    const doc = render({ kind: 'divider', index: 0, language: 'vi' })

    expect(sequence(doc)).toEqual(['divider', '1', '2', '3', '4', '5'])
    expect(doc.querySelector('[role="separator"]')?.textContent).toBe('More blogs')
    expect(doc.body.textContent).toContain('Vietnamese blogs come first. The rest follow.')
  })

  it('renders the divider between the featured story and the grid', () => {
    const doc = render({ kind: 'divider', index: 1, language: 'en' })

    expect(sequence(doc)).toEqual(['1', 'divider', '2', '3', '4', '5'])
    expect(doc.body.textContent).toContain('English blogs come first. The rest follow.')
  })

  it('splits the grid at the divider and keeps every card once', () => {
    const doc = render({ kind: 'divider', index: 3, language: 'vi' })

    expect(sequence(doc)).toEqual(['1', '2', '3', 'divider', '4', '5'])
    expect(doc.querySelectorAll('[data-language-divider]')).toHaveLength(1)
    expect(doc.querySelectorAll('[data-blog-result]')).toHaveLength(5)
  })
})

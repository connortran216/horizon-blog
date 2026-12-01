// @vitest-environment jsdom

/**
 * The article's language is a rendered contract: only markup can prove `lang`
 * covers the post's own title, metadata, cover and prose - and nothing of the
 * interface around it (back button, contents, series, reactions, comments,
 * related posts), which stays in the document language.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import horizonTheme from '../../../theme/horizon'
import { ReaderFrame, type ReaderFrameProps } from './ReaderFrame'

function render(props: Partial<ReaderFrameProps> = {}): Document {
  const markup = renderToStaticMarkup(
    <ChakraProvider theme={horizonTheme}>
      <ReaderFrame
        identity={<button data-testid="back">Back</button>}
        title={<h1 data-testid="title">Title</h1>}
        metadata={<p data-testid="metadata">Metadata</p>}
        cover={<div data-testid="cover">Cover</div>}
        headings={[{ id: 'a', text: 'Part A', depth: 2 }]}
        seriesContext={<div data-testid="series">Series</div>}
        feedback={<div data-testid="feedback">Feedback</div>}
        discussion={<div data-testid="discussion">Discussion</div>}
        related={<div data-testid="related">Related</div>}
        {...props}
      >
        <p data-testid="prose">Body</p>
      </ReaderFrame>
    </ChakraProvider>,
  )
  return new DOMParser().parseFromString(markup, 'text/html')
}

const inLang = (doc: Document, testId: string, lang: string) =>
  doc.querySelector(`[data-testid="${testId}"]`)?.closest(`[lang="${lang}"]`) != null

describe('ReaderFrame language', () => {
  it('covers the title, metadata, cover and prose of a vi post', () => {
    const doc = render({ lang: 'vi' })

    for (const id of ['title', 'metadata', 'cover', 'prose']) {
      expect(inLang(doc, id, 'vi'), id).toBe(true)
    }
  })

  it('leaves the interface around the post outside the language', () => {
    const doc = render({ lang: 'vi' })

    for (const id of ['back', 'series', 'feedback', 'discussion', 'related']) {
      expect(doc.querySelector(`[data-testid="${id}"]`), id).not.toBeNull()
      expect(inLang(doc, id, 'vi'), id).toBe(false)
    }
    expect(doc.querySelector('nav')?.closest('[lang="vi"]') ?? null).toBeNull()
  })

  it('keeps the outer article element and never puts lang on it', () => {
    const doc = render({ lang: 'vi' })
    const article = doc.querySelector('article')

    expect(article).not.toBeNull()
    expect(article?.hasAttribute('lang')).toBe(false)
    expect(article?.querySelector('[data-testid="title"]')).not.toBeNull()
  })

  it('renders no lang attribute without one', () => {
    expect(render().querySelector('[lang]')).toBeNull()
    expect(render({ lang: undefined }).querySelector('[lang]')).toBeNull()
  })
})

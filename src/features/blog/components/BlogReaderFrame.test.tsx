/**
 * The reading frame's document order.
 *
 * Rewritten for release M4. The assertions that described the old three-column
 * `Grid` and its `tableOfContentsRail` / `tableOfContentsInline` props are gone
 * with those props: the frame now hands its headings to `ReaderFrame`, which
 * renders the rail and the narrow-screen disclosure itself. What the tests
 * still prove is the thing that matters and that a pure function cannot answer
 * on its own - that reader feedback is emitted after the article and never
 * beside the byline, and that the table of contents precedes the prose.
 */

import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import theme from '../../../theme/horizon'
import BlogReaderFrame from './BlogReaderFrame'
import { BlogArchivePost } from '../blog.types'

const post: BlogArchivePost = {
  id: 76,
  title: 'Reader interaction placement',
  content_markdown: 'Body content',
  content_json: '',
  status: 'published',
  user_id: 1,
  created_at: '2026-06-06T00:00:00Z',
  updated_at: '2026-06-06T00:00:00Z',
  owner: {
    id: 1,
    name: 'Horizon Author',
  },
  tags: [
    { id: 5, name: 'database' },
    { id: 39, name: 'backend' },
  ],
}

const headings = [
  { id: 'setup', text: 'Setup', depth: 2 },
  { id: 'tradeoffs', text: 'Tradeoffs', depth: 3 },
  { id: 'result', text: 'Result', depth: 2 },
]

const render = (element: JSX.Element) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ChakraProvider theme={theme}>{element}</ChakraProvider>
    </MemoryRouter>,
  )

describe('BlogReaderFrame', () => {
  it('places reader interactions after the article content', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        interactionSection={<button type="button">Heart action</button>}
      />,
    )

    const contentPosition = markup.indexOf('Loading the article')
    const interactionPosition = markup.indexOf('Heart action')

    expect(contentPosition).toBeGreaterThan(-1)
    expect(interactionPosition).toBeGreaterThan(contentPosition)
  })

  it('orders Series context, feedback, discussion and related after the prose', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        seriesSection={<aside>Series context</aside>}
        interactionSection={<button type="button">Heart action</button>}
        discussionSection={<section>Discussion goes here</section>}
        relatedSection={<aside>More like this</aside>}
      />,
    )

    const positions = [
      'Loading the article',
      'Series context',
      'Heart action',
      'Discussion goes here',
      'More like this',
    ].map((needle) => markup.indexOf(needle))

    expect(positions.every((position) => position > -1)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it('renders the table of contents twice - rail and disclosure - before the prose', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        headings={headings}
        relatedSection={<aside>More like this</aside>}
      />,
    )

    const contentPosition = markup.indexOf('Loading the article')

    expect(markup).toContain('href="#setup"')
    expect(markup).toContain('On this page (3)')
    expect(markup.indexOf('href="#setup"')).toBeLessThan(contentPosition)
    expect(markup.lastIndexOf('href="#setup"')).toBeLessThan(contentPosition)
    expect(markup.indexOf('More like this')).toBeGreaterThan(contentPosition)
  })

  it('renders no table of contents when the article has no headings', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(markup).not.toContain('On this page')
  })

  it('renders the author action beside the name, before the dates', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="Back"
        authorArchivePath="/authors/horizon-author"
        authorAction={<button type="button">Follow action</button>}
      />,
    )

    const name = markup.indexOf('>Horizon Author</a>')
    const action = markup.indexOf('Follow action')
    expect(name).toBeGreaterThan(-1)
    expect(action).toBeGreaterThan(name)
    expect(action).toBeLessThan(markup.indexOf('<time'))
    expect(action).toBeLessThan(markup.indexOf('Loading the article'))
  })

  it('says Updated only when the edit was on a later day than publishing', () => {
    const frame = (updatedAt: string) =>
      render(
        <BlogReaderFrame
          post={{ ...post, updated_at: updatedAt }}
          loading={false}
          resolvedContent="Body content"
          onBack={() => undefined}
          backLabel="Back"
        />,
      )

    expect(frame('2026-06-06T09:30:00Z')).not.toContain('Updated')
    expect(frame('2026-06-09T09:30:00Z')).toContain('Updated')
  })

  it('renders no author action when none is given', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="Back"
        authorArchivePath="/authors/horizon-author"
      />,
    )

    expect(markup).not.toContain('Follow action')
  })

  it('passes the author section into the frame after reactions', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="Back"
        interactionSection={<button type="button">Heart action</button>}
        authorSection={<section>Author section</section>}
        discussionSection={<section>Discussion goes here</section>}
      />,
    )

    const heart = markup.indexOf('Heart action')
    const author = markup.indexOf('Author section')
    const discussion = markup.indexOf('Discussion goes here')

    expect(heart).toBeGreaterThan(-1)
    expect(author).toBeGreaterThan(heart)
    expect(discussion).toBeGreaterThan(author)
  })

  it('shows public blog tags in the reader header', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(markup).toContain('aria-label="Blog tags"')
    expect(markup).toContain('#database')
    expect(markup).toContain('#backend')
  })

  it('links header tags to their tag pages', () => {
    const markup = render(
      <BlogReaderFrame
        post={{
          ...post,
          tags: [
            { id: 5, name: 'database' },
            { id: 6, name: 'c++' },
            { id: 7, name: 'khoa-học' },
          ],
        }}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(markup).toMatch(/<a [^>]*href="\/tags\/database"[^>]*>/)
    expect(markup).toContain('href="/tags/c%2B%2B"')
    expect(markup).toContain('href="/tags/khoa-h%E1%BB%8Dc"')
    expect(markup).toContain('#database')
  })

  it('links a header tag by its key and leaves a name with no key as a plain chip', () => {
    const markup = render(
      <BlogReaderFrame
        post={{
          ...post,
          tags: [
            { id: 5, name: 'React' },
            { id: 6, name: '\u200b' },
            { id: 7, name: 'a,b' },
            { id: 8, name: '..' },
          ],
        }}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(markup).toContain('href="/tags/react"')
    expect(markup.match(/href="\/tags\//g)).toHaveLength(1)
    expect(markup).toContain('#a,b')
    expect(markup).toContain('#..')
  })

  /**
   * The single most likely thing to break on a real article at 375px. `Prose`
   * contains a bare `pre` or `table`, but `crepe-theme.css` styles
   * `.crepe-editor-wrapper table` at the same specificity and arrives with a
   * lazily imported chunk, so the frame restates the rule one level deeper.
   * This asserts the deeper rule is actually emitted, because losing it is
   * silent - the document simply starts scrolling sideways.
   */
  it('keeps wide code and tables inside the article at every width', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    const selector = markup.indexOf('.crepe-editor-wrapper pre')
    expect(selector).toBeGreaterThan(-1)

    const rule = markup.slice(selector, markup.indexOf('}', selector) + 1)

    expect(rule).toContain('.crepe-editor-wrapper table')
    expect(rule).toContain('.milkdown pre')
    expect(rule).toContain('.milkdown table')
    expect(rule).toContain('overflow-x:auto')
    expect(rule).toContain('max-width:100%')
    expect(rule).toContain('min-width:0')
    expect(rule).toContain('display:block')
  })

  it('names the author once and links the archive once', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="Back to Blog"
        authorArchivePath="/authors/horizon-author-aa1K2Lroie"
      />,
    )

    // The name is the archive link; there is no second link to the same place.
    expect(markup).toMatch(
      /<a [^>]*href="\/authors\/horizon-author-aa1K2Lroie"[^>]*>Horizon Author<\/a>/,
    )
    expect(markup).not.toContain('View archive')
    expect(markup.match(/href="\/authors\/horizon-author-aa1K2Lroie"/g)).toHaveLength(1)
  })

  /**
   * One bar, one listener.
   *
   * The page used to measure the article twice: `ReadingProgress` drew the bar
   * from its own scroll listener, and a second hook ran the same measurement
   * again to feed the reader session. The bar publishes its percentage now, so
   * the milestone events and the bar are the same number. What a rendered string
   * can hold of that is the surface: exactly one progress bar, and none at all
   * when the reading view does not ask for one.
   */
  it('measures the article once, through a single progress bar', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        showReadingProgress
        onReadingProgressChange={() => undefined}
      />,
    )

    expect(markup.match(/role="progressbar"/g)).toHaveLength(1)
    expect(markup).toContain('aria-label="Reading progress"')
  })

  it('renders no progress bar for a reading view that does not want one', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        onReadingProgressChange={() => undefined}
      />,
    )

    expect(markup).not.toContain('role="progressbar"')
  })

  /**
   * `w11.3`. Promoting the cover out of the article body used to leave its
   * caption behind as the article's own opening paragraph, rendered a whole
   * identity-and-metadata block away from the picture it described. The
   * caption now renders as a `figcaption` grouped with the image itself, in
   * the same `cover` slot, before the prose starts.
   */
  it('groups the cover caption with the cover image, ahead of the prose', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        coverImage={{ src: 'https://example.com/cover.jpg', alt: 'Cover' }}
        coverCaption="Photo credit: someone"
      />,
    )

    const figureOpen = markup.indexOf('<figure')
    const figureClose = markup.indexOf('</figure>')
    const captionPosition = markup.indexOf('Photo credit: someone')
    // The cover image's own loading placeholder reads "Loading the article
    // cover" - a superstring of the prose's Suspense fallback, "Loading the
    // article" - so the closing tag is what tells the two apart.
    const contentPosition = markup.indexOf('Loading the article<')

    expect(figureOpen).toBeGreaterThan(-1)
    expect(markup).toContain('<figcaption')
    expect(captionPosition).toBeGreaterThan(figureOpen)
    expect(captionPosition).toBeLessThan(figureClose)
    expect(figureClose).toBeLessThan(contentPosition)
  })

  it('renders the cover with no caption when none was found', () => {
    const markup = render(
      <BlogReaderFrame
        post={post}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
        coverImage={{ src: 'https://example.com/cover.jpg', alt: 'Cover' }}
      />,
    )

    expect(markup).not.toContain('<figcaption')
  })

  it('tells a missing blog apart from a failed request', () => {
    const missing = render(
      <BlogReaderFrame
        post={null}
        loading={false}
        isMissing
        resolvedContent=""
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )
    const failed = render(
      <BlogReaderFrame
        post={null}
        loading={false}
        loadError="HTTP 503"
        resolvedContent=""
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(missing).toContain('We could not find this blog.')
    expect(failed).toContain('We could not load this blog.')
    expect(failed).not.toContain('HTTP 503')
  })

  /**
   * `uix.9`. A missing blog used to render one grey sentence: no heading, and
   * nothing to click. A missing Series already offered a title and two links,
   * and there is no reason the two dead ends should differ.
   */
  it('gives a missing blog a heading and a way out', () => {
    const markup = render(
      <BlogReaderFrame
        post={null}
        loading={false}
        isMissing
        resolvedContent=""
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(markup).toContain('<h1')
    expect(markup).toContain('This blog is not here')
    expect(markup).toContain('href="/blog"')
    expect(markup).toContain('href="/series"')
    // Absence is not failure: a second request finds it just as missing.
    expect(markup).not.toContain('Try to load this blog again')
  })

  it('gives a failed request the same substance, plus the retry it can use', () => {
    const markup = render(
      <BlogReaderFrame
        post={null}
        loading={false}
        loadError="HTTP 503"
        resolvedContent=""
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    expect(markup).toContain('<h1')
    expect(markup).toContain('This blog did not load')
    expect(markup).toContain('href="/blog"')
  })

  it('links the topic above the title', () => {
    const markup = render(
      <BlogReaderFrame
        post={{ ...post, topic: { id: 3, slug: 'engineering', name: 'Engineering' } }}
        loading={false}
        resolvedContent="Body content"
        onBack={() => undefined}
        backLabel="View archive"
      />,
    )

    const link = markup.indexOf('href="/topics/engineering"')

    expect(link).toBeGreaterThan(-1)
    expect(markup).toContain('aria-label="Topic: Engineering"')
    expect(link).toBeLessThan(markup.indexOf('<h1'))
  })

  it('renders no topic line for a post without one', () => {
    for (const topic of [undefined, null, { id: 1, slug: 'Bad Slug', name: 'Bad' }]) {
      const markup = render(
        <BlogReaderFrame
          post={{ ...post, topic }}
          loading={false}
          resolvedContent="Body content"
          onBack={() => undefined}
          backLabel="View archive"
        />,
      )

      expect(markup).not.toContain('/topics/')
      expect(markup).not.toContain('Topic:')
    }
  })

  it('declares the post language on the article', () => {
    for (const language of ['vi', 'en'] as const) {
      const markup = render(
        <BlogReaderFrame
          post={{ ...post, language }}
          loading={false}
          resolvedContent="Body content"
          onBack={() => undefined}
          backLabel="View archive"
        />,
      )

      expect(markup).not.toMatch(/<article[^>]*\slang=/)
      expect(markup).toMatch(
        new RegExp(`<div[^>]*\\slang="${language}"[^>]*>(<style[^>]*>[^<]*</style>)*<h1`),
      )
      expect(markup.match(/\slang="/g)).toHaveLength(2)
    }
  })

  it('declares nothing for a post with no language', () => {
    for (const language of [undefined, null]) {
      const markup = render(
        <BlogReaderFrame
          post={{ ...post, language }}
          loading={false}
          resolvedContent="Body content"
          onBack={() => undefined}
          backLabel="View archive"
        />,
      )

      expect(markup).not.toContain(' lang=')
      expect(markup).not.toMatch(/lang="(null|unknown|undefined)"/)
    }
  })

  describe('the original source line', () => {
    const renderWith = (original_url: string | null | undefined) =>
      render(
        <BlogReaderFrame
          post={{ ...post, original_url }}
          loading={false}
          resolvedContent="Body content"
          onBack={() => undefined}
          backLabel="Back"
        />,
      )
    const anchorFor = (markup: string, href: string) =>
      markup.match(
        new RegExp(`<a [^>]*href="${href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`),
      )?.[0]

    it('shows First published at the host with nofollow noopener noreferrer', () => {
      const markup = renderWith('https://www.dev.to/me/original-post?x=1')
      const anchor = anchorFor(markup, 'https://www.dev.to/me/original-post?x=1')

      const text = markup.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '')
      expect(text).toContain('First published at dev.to (opens in a new tab)')
      expect(anchor).toMatch(/^<a /)
      expect(anchor).toContain('rel="nofollow noopener noreferrer"')
      expect(anchor).toContain('target="_blank"')
      // After the tags in the opening metadata, before the prose.
      expect(markup.indexOf('First published at')).toBeGreaterThan(markup.indexOf('Blog tags'))
      expect(markup.indexOf('First published at')).toBeLessThan(
        markup.indexOf('Loading the article'),
      )
    })

    it.each([
      'javascript:alert(1)',
      'data:text/html,x',
      '/relative/path',
      'https://user:pw@dev.to/a',
      'ftp://dev.to/a',
      null,
      undefined,
      '',
    ])('renders nothing for %s', (value) => {
      const markup = renderWith(value)

      expect(markup).not.toContain('First published at')
      expect(markup).not.toContain('nofollow')
    })

    it('renders nothing for a 2049-character address', () => {
      const long = `https://dev.to/${'a'.repeat(2049 - 'https://dev.to/'.length)}`

      expect(renderWith(long)).not.toContain('First published at')
    })
  })
})

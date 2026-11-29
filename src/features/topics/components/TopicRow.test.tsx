import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'

import theme from '../../../theme/horizon'
import type { TopicLink } from '../topics.presentation'
import TopicRow from './TopicRow'

const topics: TopicLink[] = [
  { slug: 'engineering', name: 'Engineering', count: 12, href: '/topics/engineering' },
  { slug: 'ai', name: 'AI', count: 1, href: '/topics/ai' },
]

const render = (node: JSX.Element) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>{node}</MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

describe('TopicRow', () => {
  it('renders nothing for no topics', () => {
    // No provider either: the row itself must emit no markup at all.
    expect(renderToStaticMarkup(<TopicRow topics={[]} />)).toBe('')
    expect(renderToStaticMarkup(<TopicRow topics={[]} heading="Browse by topic" />)).toBe('')
  })

  it('renders each topic as a link to its page with its count', () => {
    const doc = render(<TopicRow topics={topics} />)
    const anchors = Array.from(doc.querySelectorAll('a'))

    expect(anchors.map((anchor) => anchor.getAttribute('href'))).toEqual([
      '/topics/engineering',
      '/topics/ai',
    ])
    expect(anchors[0].textContent).toBe('Engineering12')
    expect(anchors[1].textContent).toBe('AI1')
    expect(doc.body.textContent).not.toMatch(/null|undefined/)
  })

  it('names each link with its count', () => {
    const doc = render(<TopicRow topics={topics} />)
    const labels = Array.from(doc.querySelectorAll('a')).map((a) => a.getAttribute('aria-label'))

    expect(labels).toEqual(['Engineering, 12 blogs', 'AI, 1 blog'])
  })

  it('labels the row Browse by topic', () => {
    const bare = render(<TopicRow topics={topics} />)
    expect(bare.body.textContent).toContain('Topics')
    expect(bare.querySelector('[role="list"]')?.getAttribute('aria-label')).toBe('Browse by topic')
    expect(bare.querySelector('h2')).toBeNull()

    const titled = render(<TopicRow topics={topics} heading="Browse by topic" />)
    const heading = titled.querySelector('h2')
    expect(heading?.textContent).toBe('Browse by topic')
    expect(titled.querySelector('section')?.getAttribute('aria-labelledby')).toBe(heading?.id)
    // The heading names the list, so the label is not repeated on it.
    expect(titled.querySelector('[role="list"]')?.getAttribute('aria-label')).toBeNull()
  })

  it('is not a navigation landmark', () => {
    const doc = render(<TopicRow topics={topics} heading="Browse by topic" />)

    expect(doc.querySelector('nav')).toBeNull()
  })

  describe('a 64-character name at 320 px', () => {
    const long = 'a'.repeat(30) + '-' + 'b'.repeat(33)
    const longTopics: TopicLink[] = [
      {
        slug: long,
        name: 'Distributed systems and the long road to consistency in practice ok',
        count: 1204,
        href: `/topics/${long}`,
      },
    ]
    const renderWithStyles = (node: JSX.Element) =>
      new JSDOM(
        renderToStaticMarkup(
          <ChakraProvider theme={theme}>
            <MemoryRouter>{node}</MemoryRouter>
          </ChakraProvider>,
        ),
      ).window

    it('lets every flex item of the list shrink and caps it at the row width', () => {
      const window = renderWithStyles(<TopicRow topics={longTopics} />)
      const list = window.document.querySelector('[role="list"]') as HTMLElement
      // The flex items are Stagger's Reveal wrappers, not the listitems.
      const items = Array.from(list.children) as HTMLElement[]

      expect(items.length).toBeGreaterThan(0)
      for (const item of items) {
        const style = window.getComputedStyle(item)
        expect(style.minWidth).toBe('0px')
        expect(style.maxWidth).toBe('100%')
      }
    })

    it('still names and titles the truncated chip with its full name and count', () => {
      const doc = render(<TopicRow topics={longTopics} />)
      const anchor = doc.querySelector('a') as HTMLElement
      const full = `${longTopics[0].name}, 1204 blogs`

      expect(anchor.getAttribute('aria-label')).toBe(full)
      expect(anchor.getAttribute('title')).toBe(full)
    })
  })
})

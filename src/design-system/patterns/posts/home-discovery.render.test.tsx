import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import { PostCard } from './PostCard'
import { SignatureStory } from './SignatureStory'
import { samplePostWithManyTags as post } from './fixtures'

const render = (node: JSX.Element) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>{node}</MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

describe('Home discovery', () => {
  it('makes Signature artwork a named link to the same article as its heading', () => {
    const doc = render(<SignatureStory post={post} />)
    const cover = doc.querySelector('img')?.closest('a')
    expect(cover?.getAttribute('href')).toBe(post.href)
    expect(cover?.getAttribute('aria-label')).toContain(post.title)
    expect(doc.querySelector('h2 a')?.textContent).toBe(post.title)
    expect(doc.querySelector('a a')).toBeNull()
  })

  it('puts one topic after the title in compact cards, without modifying post data', () => {
    const doc = render(<PostCard post={post} topicPresentation="compact" />)
    const article = doc.querySelector('article')!
    const title = article.querySelector('h3')!
    const after = title.nextElementSibling!
    expect(after.textContent).toBe(post.tags![0])
    expect(article.textContent).not.toContain('+')
    for (const tag of post.tags!.slice(1)) expect(after.textContent).not.toContain(tag)
    expect(post.tags!.length).toBeGreaterThan(1)
  })

  it('keeps the default card topic list before the title', () => {
    const doc = render(<PostCard post={post} />)
    const title = doc.querySelector('h3')!
    expect(title.previousElementSibling?.textContent).toContain(post.tags![0])
    expect(title.previousElementSibling?.textContent).toContain('+')
  })
})

describe('Signature cover fitting', () => {
  it.each(['contain', 'cover'] as const)(
    'supports %s without changing content or destinations',
    (fit) => {
      const markup = renderToStaticMarkup(
        <ChakraProvider theme={theme}>
          <MemoryRouter>
            <SignatureStory post={post} coverFit={fit} />
          </MemoryRouter>
        </ChakraProvider>,
      )
      expect(markup).toContain(`object-fit:${fit}`)
      const doc = new JSDOM(markup).window.document
      expect(doc.querySelector('h2 a')?.textContent).toBe(post.title)
      expect(doc.querySelector('img')?.closest('a')?.getAttribute('href')).toBe(post.href)
    },
  )
})

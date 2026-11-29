import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import { FeaturedStory } from './FeaturedStory'
import { PostCard } from './PostCard'
import { SignatureStory } from './SignatureStory'
import { samplePost, samplePostInVietnamese } from './fixtures'

const render = (node: JSX.Element) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>{node}</MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

const surfaces = (post: typeof samplePost) => [
  <PostCard key="c" post={post} />,
  <FeaturedStory key="f" post={post} />,
  <SignatureStory key="s" post={post} />,
]

describe('language label', () => {
  it('PostCard, FeaturedStory and SignatureStory show the language and set lang on the title and excerpt', () => {
    for (const node of surfaces(samplePostInVietnamese)) {
      const doc = render(node)
      const label = doc.querySelector('[aria-label="Language: Vietnamese"]')

      expect(label?.textContent).toBe('Vietnamese')
      expect(doc.querySelector('h1[lang="vi"], h2[lang="vi"], h3[lang="vi"]')).not.toBeNull()
      expect(doc.querySelector('p[lang="vi"]')).not.toBeNull()
    }
    for (const node of surfaces(samplePost)) {
      const doc = render(node)
      expect(doc.querySelector('[aria-label="Language: English"]')?.textContent).toBe('English')
      expect(doc.querySelector('[lang="en"]')).not.toBeNull()
    }
  })

  it('a null language adds no label and no lang', () => {
    const post = { ...samplePost, metadata: { ...samplePost.metadata, language: null } }

    for (const node of surfaces(post)) {
      const doc = render(node)
      expect(doc.querySelector('[aria-label^="Language:"]')).toBeNull()
      expect(doc.querySelector('[lang]')).toBeNull()
      expect(doc.body.textContent).not.toMatch(/English|Vietnamese|unknown|null/i)
    }
  })
})

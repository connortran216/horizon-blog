import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import { FeaturedStory } from './FeaturedStory'
import { PostCard } from './PostCard'
import { SignatureStory } from './SignatureStory'
import { samplePostWithLinkedTags as post, samplePostWithManyTags } from './fixtures'

const render = (node: JSX.Element) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>{node}</MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

const tagAnchors = (doc: Document) =>
  Array.from(doc.querySelectorAll('a')).filter((anchor) =>
    (anchor.getAttribute('href') ?? '').startsWith('/tags/'),
  )

describe('linked tags', () => {
  it('PostCard renders each visible tag as a link', () => {
    const doc = render(<PostCard post={post} />)
    const anchors = tagAnchors(doc)

    expect(anchors.length).toBeGreaterThan(0)
    for (const anchor of anchors) {
      const tag = anchor.textContent!
      expect(anchor.getAttribute('href')).toBe(post.tagHrefs![tag])
    }
    expect(doc.querySelector('a a')).toBeNull()
  })

  it('PostCard links the one compact topic too', () => {
    const doc = render(<PostCard post={post} topicPresentation="compact" />)

    expect(tagAnchors(doc).map((anchor) => anchor.textContent)).toEqual([post.tags![0]])
  })

  it('FeaturedStory renders linked tags', () => {
    const doc = render(<FeaturedStory post={post} />)

    expect(tagAnchors(doc).length).toBeGreaterThan(0)
    expect(doc.querySelector('a a')).toBeNull()
  })

  it('SignatureStory renders linked tags', () => {
    const doc = render(<SignatureStory post={post} />)

    expect(tagAnchors(doc).length).toBeGreaterThan(0)
    expect(doc.querySelector('a a')).toBeNull()
  })

  it('the +N more chip stays a plain label', () => {
    for (const node of [
      <PostCard key="c" post={post} />,
      <FeaturedStory key="f" post={post} />,
      <SignatureStory key="s" post={post} />,
    ]) {
      const doc = render(node)
      const overflow = Array.from(doc.querySelectorAll('span')).find((el) =>
        /^\+\d+ more$/.test(el.textContent ?? ''),
      )

      expect(overflow).toBeDefined()
      expect(overflow!.closest('a')).toBeNull()
    }
  })

  it('tags without hrefs stay plain spans', () => {
    for (const node of [
      <PostCard key="c" post={samplePostWithManyTags} />,
      <FeaturedStory key="f" post={samplePostWithManyTags} />,
      <SignatureStory key="s" post={samplePostWithManyTags} />,
    ]) {
      expect(tagAnchors(render(node))).toEqual([])
    }
  })
})

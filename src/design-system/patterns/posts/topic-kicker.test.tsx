import { ChakraProvider } from '@chakra-ui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import theme from '../../../theme/horizon'
import { FeaturedStory } from './FeaturedStory'
import { PostCard } from './PostCard'
import { SignatureStory } from './SignatureStory'
import { samplePost, samplePostWithTopic } from './fixtures'

const render = (node: JSX.Element) =>
  new JSDOM(
    renderToStaticMarkup(
      <ChakraProvider theme={theme}>
        <MemoryRouter>{node}</MemoryRouter>
      </ChakraProvider>,
    ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''),
  ).window.document

const kickers = (doc: Document) =>
  Array.from(doc.querySelectorAll('a')).filter((anchor) =>
    (anchor.getAttribute('href') ?? '').startsWith('/topics/'),
  )

describe('topic kicker', () => {
  it('PostCard renders the topic as a link above the title', () => {
    const doc = render(<PostCard post={samplePostWithTopic} />)
    const [kicker] = kickers(doc)

    expect(kickers(doc)).toHaveLength(1)
    expect(kicker.getAttribute('href')).toBe(samplePostWithTopic.topic!.href)
    expect(kicker.textContent).toBe(samplePostWithTopic.topic!.name)
    expect(kicker.getAttribute('aria-label')).toBe(`Topic: ${samplePostWithTopic.topic!.name}`)

    const heading = doc.querySelector('h2, h3')!
    expect(kicker.compareDocumentPosition(heading) & 4).toBe(4) // the title follows the kicker
  })

  it('FeaturedStory and SignatureStory render the topic link', () => {
    for (const node of [
      <FeaturedStory key="f" post={samplePostWithTopic} />,
      <SignatureStory key="s" post={samplePostWithTopic} />,
    ]) {
      const doc = render(node)
      expect(kickers(doc)).toHaveLength(1)
      expect(kickers(doc)[0].textContent).toBe(samplePostWithTopic.topic!.name)
    }
  })

  it('a null topic renders no kicker', () => {
    for (const post of [samplePost, { ...samplePost, topic: null }]) {
      for (const node of [
        <PostCard key="c" post={post} />,
        <FeaturedStory key="f" post={post} />,
        <SignatureStory key="s" post={post} />,
      ]) {
        const doc = render(node)
        expect(kickers(doc)).toHaveLength(0)
        expect(doc.body.textContent).not.toMatch(/null|undefined/)
      }
    }
  })

  it('the label and the kicker share one row', () => {
    const doc = render(<PostCard post={samplePostWithTopic} label="Most read" />)
    const [kicker] = kickers(doc)
    const row = kicker.parentElement!.parentElement!

    expect(row.textContent).toContain('Most read')
    expect(row.textContent).toContain(samplePostWithTopic.topic!.name)
  })

  it('the kicker is not inside the title link', () => {
    const doc = render(<PostCard post={samplePostWithTopic} />)

    expect(doc.querySelector('h2 a a, h3 a a, a a')).toBeNull()
    expect(kickers(doc)[0].closest('h2, h3')).toBeNull()
  })
})

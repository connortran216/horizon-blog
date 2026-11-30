import { describe, expect, it } from 'vitest'
import {
  EMBED_LANGUAGES,
  cleanText,
  embedKind,
  parseLinkCard,
  parseYouTubeUrl,
  serializeLinkCard,
  validateHttpUrl,
  youTubeEmbedSrc,
  youTubeWatchUrl,
} from './embed-blocks.mjs'

const ID = 'dQw4w9WgXcQ'

describe('embed block validators', () => {
  it('names the two fence languages', () => {
    expect(EMBED_LANGUAGES).toEqual({ video: 'youtube', card: 'link-card' })
  })

  it('accepts watch, youtu.be, shorts, live, embed and nocookie addresses', () => {
    const addresses = [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&list=PL1`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `  https://youtu.be/${ID}  `,
    ]

    for (const address of addresses) {
      expect(parseYouTubeUrl(address)).toEqual({ id: ID })
    }
  })

  it('refuses youtube.com.evil.test, evilyoutube.com and a user-info host', () => {
    expect(parseYouTubeUrl(`https://youtube.com.evil.test/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl(`https://evilyoutube.com/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl(`https://www.youtube.com@evil.test/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl(`https://user:pw@www.youtube.com/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl(`https://vimeo.com/watch?v=${ID}`)).toBeNull()
  })

  it('refuses a port, javascript:, data: and relative values', () => {
    expect(parseYouTubeUrl(`https://www.youtube.com:8443/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl(`javascript:alert(1)//www.youtube.com/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(parseYouTubeUrl(`/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubeUrl(ID)).toBeNull()
    expect(parseYouTubeUrl(null)).toBeNull()
  })

  it('refuses an id that is not 11 safe characters', () => {
    expect(parseYouTubeUrl('https://youtu.be/short')).toBeNull()
    expect(parseYouTubeUrl(`https://youtu.be/${ID}x`)).toBeNull()
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=abc"onload="x')).toBeNull()
    expect(parseYouTubeUrl('https://www.youtube.com/watch')).toBeNull()
    expect(parseYouTubeUrl(`https://www.youtube.com/playlist?list=${ID}`)).toBeNull()
  })

  it('refuses two lines', () => {
    expect(parseYouTubeUrl(`https://youtu.be/${ID}\nhttps://youtu.be/${ID}`)).toBeNull()
    expect(parseYouTubeUrl(`https://youtu.be/${ID}\r\n<script>`)).toBeNull()
  })

  it('reads t=1m30s and start=90 and drops a start over a day', () => {
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=1m30s`)).toEqual({ id: ID, start: 90 })
    expect(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&start=90`)).toEqual({
      id: ID,
      start: 90,
    })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=42`)).toEqual({ id: ID, start: 42 })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=1h2m3s`)).toEqual({ id: ID, start: 3723 })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=86400`)).toEqual({ id: ID, start: 86400 })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=86401`)).toEqual({ id: ID })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=0`)).toEqual({ id: ID })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=abc`)).toEqual({ id: ID })
  })

  it('always builds the embed on www.youtube-nocookie.com', () => {
    expect(youTubeEmbedSrc({ id: ID })).toBe(`https://www.youtube-nocookie.com/embed/${ID}`)
    expect(youTubeEmbedSrc({ id: ID, start: 90 })).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}?start=90`,
    )
    expect(youTubeWatchUrl({ id: ID, start: 42 })).toBe(
      `https://www.youtube.com/watch?v=${ID}&t=42`,
    )
    expect(youTubeWatchUrl({ id: ID })).toBe(`https://www.youtube.com/watch?v=${ID}`)
  })

  it('validates http addresses', () => {
    expect(validateHttpUrl('https://example.com/a')).toBe('https://example.com/a')
    expect(validateHttpUrl('http://example.com')).toBe('http://example.com/')
    expect(validateHttpUrl('javascript:alert(1)')).toBeNull()
    expect(validateHttpUrl('https://example.com:444/')).toBeNull()
    expect(validateHttpUrl(`https://example.com/${'a'.repeat(2100)}`)).toBeNull()
  })
})

describe('link card rules', () => {
  const card = {
    url: 'https://dev.to/someone/a-post',
    title: 'A post',
    description: 'Short summary.',
    image_url: 'https://media.dev.to/cover.png',
    site_name: 'DEV Community',
  }

  it('round-trips a card through serialize and parse', () => {
    const line = serializeLinkCard(card)

    expect(line).not.toBeNull()
    expect(line).not.toContain('\n')
    expect(line?.startsWith('{"url":')).toBe(true)
    expect(parseLinkCard(line)).toEqual(card)
  })

  it('refuses a card that is not an object or has a bad url', () => {
    expect(parseLinkCard('[1,2]')).toBeNull()
    expect(parseLinkCard('"https://example.com"')).toBeNull()
    expect(parseLinkCard('not json')).toBeNull()
    expect(parseLinkCard('null')).toBeNull()
    expect(parseLinkCard(JSON.stringify({ ...card, url: 'javascript:alert(1)' }))).toBeNull()
    expect(parseLinkCard(JSON.stringify({ ...card, url: 'data:text/html,x' }))).toBeNull()
    expect(parseLinkCard(JSON.stringify({ ...card, url: '/relative' }))).toBeNull()
    expect(parseLinkCard(JSON.stringify({ ...card, url: 'https://u:p@example.com/' }))).toBeNull()
    expect(serializeLinkCard({ ...card, url: 'ftp://example.com' })).toBeNull()
    expect(serializeLinkCard(null)).toBeNull()
  })

  it('drops an http image and keeps an https one', () => {
    expect(parseLinkCard(JSON.stringify({ ...card, image_url: 'http://x.test/a.png' }))).toEqual({
      url: card.url,
      title: card.title,
      description: card.description,
      site_name: card.site_name,
    })
    expect(
      parseLinkCard(JSON.stringify({ ...card, image_url: 'javascript:alert(1)' }))?.image_url,
    ).toBeUndefined()
    expect(parseLinkCard(JSON.stringify(card))?.image_url).toBe(card.image_url)
  })

  it('keeps an image url with a quote-breaking query as one inert value', () => {
    const hostile = 'https://img.test/a.png?x="onerror="alert(1)&y=\'><script>'
    const parsed = parseLinkCard(JSON.stringify({ ...card, image_url: hostile }))

    expect(parsed?.image_url).toBeDefined()
    expect(parsed?.image_url).not.toContain('"')
    expect(parsed?.image_url).not.toContain('<')
    expect(parsed?.image_url).not.toContain("'")
    expect(new URL(parsed?.image_url ?? '').hostname).toBe('img.test')
  })

  it('refuses an image address with whitespace', () => {
    expect(
      parseLinkCard(JSON.stringify({ ...card, image_url: 'https://img.test/a b.png' }))?.image_url,
    ).toBeUndefined()
  })

  it('caps and cleans title, description and site', () => {
    const parsed = parseLinkCard(
      JSON.stringify({
        url: card.url,
        title: `  A\u0000  \n  title ${'t'.repeat(300)}`,
        description: 'd'.repeat(400),
        site_name: 's'.repeat(150),
      }),
    )

    expect(parsed?.title?.startsWith('A title t')).toBe(true)
    expect(Array.from(parsed?.title ?? '')).toHaveLength(200)
    expect(Array.from(parsed?.description ?? '')).toHaveLength(300)
    expect(Array.from(parsed?.site_name ?? '')).toHaveLength(100)
    expect(cleanText('   ', 10)).toBeUndefined()
    expect(cleanText(5, 10)).toBeUndefined()
  })

  it('falls back to the host for site_name', () => {
    expect(parseLinkCard(JSON.stringify({ url: 'https://example.com/a', site_name: ' ' }))).toEqual(
      {
        url: 'https://example.com/a',
        site_name: 'example.com',
      },
    )
    expect(parseLinkCard(JSON.stringify({ url: 'https://example.com/a' }))?.site_name).toBe(
      'example.com',
    )
  })

  it('keeps markup in titles as plain characters', () => {
    const title = '<img src=x onerror=alert(1)>'
    const parsed = parseLinkCard(JSON.stringify({ ...card, title }))

    expect(parsed?.title).toBe(title)
    expect(serializeLinkCard({ ...card, title })).toContain('<img src=x onerror=alert(1)>')
  })
})

describe('embed kind, text cleaning and limits', () => {
  it('reads the first fence token, lowercased', () => {
    expect(embedKind('youtube')).toBe('video')
    expect(embedKind('YouTube')).toBe('video')
    expect(embedKind('youtube extra words')).toBe('video')
    expect(embedKind(' Link-Card ')).toBe('card')
    expect(embedKind('mermaid')).toBeNull()
    expect(embedKind(undefined)).toBeNull()
    expect(embedKind('')).toBeNull()
  })

  it('strips bidi and other format controls from card text', () => {
    expect(cleanText('gi\u202Ethub\u200B.com\u2066', 50)).toBe('github.com')
    expect(
      parseLinkCard(
        JSON.stringify({ url: 'https://a.test/', title: 'A\u202Eb', site_name: '\u200F' }),
      )?.title,
    ).toBe('Ab')
  })

  it('keeps a valid start when t cannot be parsed', () => {
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=abc&start=90`)).toEqual({ id: ID, start: 90 })
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=30&start=90`)).toEqual({ id: ID, start: 30 })
  })

  it('refuses a card body over 8192 characters before parsing', () => {
    const body = JSON.stringify({ url: 'https://a.test/', title: 'x'.repeat(9000) })

    expect(parseLinkCard(body)).toBeNull()
    expect(parseLinkCard(JSON.stringify({ url: 'https://a.test/', title: 'ok' }))).not.toBeNull()
  })
})

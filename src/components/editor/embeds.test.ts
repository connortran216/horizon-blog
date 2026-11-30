// @vitest-environment jsdom
import DOMPurify from 'dompurify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  YOUTUBE_ALLOW,
  YOUTUBE_REFERRER_POLICY,
  YOUTUBE_SANDBOX,
  buildInvalidEmbed,
  buildLinkCard,
  buildYouTubeEmbed,
  createEmbedPreviewRenderer,
} from './embeds'

const ID = 'dQw4w9WgXcQ'
const card = {
  url: 'https://dev.to/someone/a-post',
  title: 'A post',
  description: 'Short summary.',
  image_url: 'https://media.dev.to/cover.png',
  site_name: 'DEV Community',
}

const run = (readOnly: boolean, language: string, content: string) => {
  const applyPreview = vi.fn()
  const result = createEmbedPreviewRenderer({ readOnly })(language, content, applyPreview)

  return { applyPreview, result }
}

describe('YouTube embed', () => {
  it('builder: sets the exact sandbox, allow, referrerpolicy, loading, title and nocookie src (before Crepe sanitizes)', () => {
    const element = buildYouTubeEmbed({ id: ID, start: 90 }) as HTMLElement
    const iframe = element.querySelector('iframe') as HTMLIFrameElement

    expect(iframe.getAttribute('src')).toBe(`https://www.youtube-nocookie.com/embed/${ID}?start=90`)
    expect(iframe.getAttribute('sandbox')).toBe(YOUTUBE_SANDBOX)
    expect(YOUTUBE_SANDBOX).toBe(
      'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox',
    )
    expect(iframe.getAttribute('allow')).toBe(YOUTUBE_ALLOW)
    expect(YOUTUBE_ALLOW).toBe('encrypted-media; picture-in-picture; fullscreen')
    expect(iframe.getAttribute('referrerpolicy')).toBe(YOUTUBE_REFERRER_POLICY)
    expect(YOUTUBE_REFERRER_POLICY).toBe('strict-origin-when-cross-origin')
    expect(iframe.getAttribute('loading')).toBe('lazy')
    expect(iframe.getAttribute('title')).toBe('YouTube video starting at 1:30')
    expect(iframe.hasAttribute('allowfullscreen')).toBe(true)
    expect(iframe.getAttribute('width')).toBe('560')
    expect(iframe.getAttribute('height')).toBe('315')
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-top-navigation')
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-forms')
    expect(buildYouTubeEmbed({ id: ID })?.querySelector('iframe')?.getAttribute('title')).toBe(
      'YouTube video',
    )
  })

  it('adds the Watch on YouTube link', () => {
    const element = buildYouTubeEmbed({ id: ID, start: 42 }) as HTMLElement
    const link = element.querySelector('a') as HTMLAnchorElement

    expect(link.textContent).toBe('Watch on YouTube')
    expect(link.getAttribute('href')).toBe(`https://www.youtube.com/watch?v=${ID}&t=42`)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('creates no iframe for a vimeo, look-alike, non-allow-listed or script address', () => {
    const hostile = [
      'https://vimeo.com/123456789',
      `https://youtube.com.evil.test/embed/${ID}`,
      'https://evil.test/embed',
      `javascript:alert(1)//youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/embed/${ID}"><script>`,
    ]

    for (const content of hostile) {
      const { applyPreview } = run(false, 'youtube', content)
      const element = applyPreview.mock.calls[0][0] as HTMLElement

      expect(element.querySelector('iframe')).toBeNull()
    }

    expect(buildYouTubeEmbed({ id: 'x" onload="y' })).toBeNull()
  })
})

describe('link card', () => {
  it('renders a card link with escaped text', () => {
    const title = '<img src=x onerror=alert(1)>'
    const element = buildLinkCard({ ...card, title, description: '<script>alert(2)</script>' })

    expect(element?.tagName).toBe('A')
    expect(element?.querySelectorAll('img')).toHaveLength(1)
    expect(element?.querySelector('.horizon-link-card__image')).not.toBeNull()
    expect(element?.querySelector('.horizon-link-card__title')?.textContent).toBe(title)
    expect(element?.querySelector('script')).toBeNull()
    expect(element?.querySelector('[onerror]')).toBeNull()
    expect(element?.getAttribute('href')).toBe(card.url)
    expect(element?.getAttribute('target')).toBe('_blank')
    expect(element?.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('creates no image from a title and none when the card has no image', () => {
    const element = buildLinkCard({
      url: card.url,
      title: '<img src=x onerror=alert(1)>',
      site_name: 'DEV',
    })

    expect(element?.querySelectorAll('img')).toHaveLength(0)
  })

  it('refuses a javascript: url', () => {
    expect(buildLinkCard({ ...card, url: 'javascript:alert(1)' })).toBeNull()

    const { applyPreview } = run(
      false,
      'link-card',
      JSON.stringify({ ...card, url: 'javascript:alert(1)' }),
    )
    const element = applyPreview.mock.calls[0][0] as HTMLElement

    expect(element.querySelector('a')).toBeNull()
    expect(element.classList.contains('horizon-embed--invalid')).toBe(true)
  })

  it('builder: sets no-referrer, lazy, size attributes and alt on the card image (before Crepe sanitizes)', () => {
    const image = buildLinkCard(card)?.querySelector('img') as HTMLImageElement

    expect(image.getAttribute('src')).toBe(card.image_url)
    expect(image.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(image.getAttribute('loading')).toBe('lazy')
    expect(image.getAttribute('decoding')).toBe('async')
    expect(image.getAttribute('width')).toBe('1200')
    expect(image.getAttribute('height')).toBe('630')
    expect(image.getAttribute('alt')).toBe('Preview image from DEV Community')
  })

  it('keeps a quote-breaking image query inside the src attribute', () => {
    const element = buildLinkCard({
      ...card,
      image_url: 'https://img.test/a.png?x="onerror="alert(1)&y=\'><script>',
    })
    const image = element?.querySelector('img') as HTMLImageElement

    expect(image.getAttributeNames().sort()).toEqual(
      ['alt', 'class', 'decoding', 'height', 'loading', 'referrerpolicy', 'src', 'width'].sort(),
    )
    expect(element?.querySelector('script')).toBeNull()
  })

  it('removes the image on error and keeps the card', () => {
    const element = buildLinkCard(card) as HTMLElement
    const image = element.querySelector('img') as HTMLImageElement

    image.dispatchEvent(new Event('error'))

    expect(element.querySelector('img')).toBeNull()
    expect(element.querySelector('.horizon-link-card__title')?.textContent).toBe('A post')
  })

  it('renders no image for an http image_url', () => {
    const element = buildLinkCard({ ...card, image_url: 'http://media.dev.to/cover.png' })

    expect(element?.querySelector('img')).toBeNull()
    expect(element?.querySelector('.horizon-link-card__title')).not.toBeNull()
  })

  it('uses the host as the title line when there is no title', () => {
    const element = buildLinkCard({ url: 'https://example.com/x', site_name: 'Example' })

    expect(element?.querySelector('.horizon-link-card__title')?.textContent).toBe('example.com')
  })
})

describe('invalid blocks and routing', () => {
  it('renders a hidden element for an invalid block when reading', () => {
    const element = buildInvalidEmbed('card', true)

    expect(element.hidden).toBe(true)
    expect(element.textContent).toBe('')

    const { applyPreview } = run(true, 'link-card', '{not json')
    const preview = applyPreview.mock.calls[0][0] as HTMLElement

    expect(preview.hidden).toBe(true)
    expect(preview.textContent).not.toContain('not json')
  })

  it('renders an explanation for an invalid block when writing', () => {
    expect(buildInvalidEmbed('video', false).textContent).toBe(
      "This video link isn't a YouTube address.",
    )
    expect(buildInvalidEmbed('card', false).textContent).toBe("This link card can't be shown.")
    expect(buildInvalidEmbed('card', false).hidden).toBe(false)
  })

  it('returns null for other languages and never calls applyPreview', () => {
    const { applyPreview, result } = run(false, 'mermaid', 'graph TD')

    expect(result).toBeNull()
    expect(applyPreview).not.toHaveBeenCalled()
  })

  it('never returns a string', () => {
    const inputs: Array<[string, string]> = [
      ['youtube', `https://youtu.be/${ID}`],
      ['youtube', 'nope'],
      ['YouTube ', `https://youtu.be/${ID}`],
      ['link-card', JSON.stringify(card)],
      ['link-card', 'nope'],
      ['link-card', '[]'],
    ]

    for (const readOnly of [true, false]) {
      for (const [language, content] of inputs) {
        const { applyPreview } = run(readOnly, language, content)

        expect(applyPreview).toHaveBeenCalledTimes(1)
        expect(applyPreview.mock.calls[0][0]).toBeInstanceOf(HTMLElement)
      }
    }
  })
})

/*
 * Crepe sanitizes whatever `applyPreview` receives with DOMPurify defaults before it reaches the
 * page. These tests do the same, then wait for the mount step, and assert on the final DOM.
 */
const flush = () => new Promise((resolve) => setTimeout(resolve, 80))

const renderFinal = async (readOnly: boolean, language: string, content: string) => {
  const host = document.createElement('div')
  document.body.append(host)
  const applyPreview = vi.fn((value: unknown) => {
    host.innerHTML = DOMPurify.sanitize(value as HTMLElement)
  })

  createEmbedPreviewRenderer({ readOnly })(language, content, applyPreview)
  await flush()

  return { host, applyPreview }
}

describe('final DOM after Crepe sanitizes the preview', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('shows the youtube iframe with the exact attributes', async () => {
    const { host } = await renderFinal(false, 'youtube', `https://youtu.be/${ID}?t=1m30s`)
    const iframe = host.querySelector(
      'iframe[src^="https://www.youtube-nocookie.com/embed/"]',
    ) as HTMLIFrameElement

    expect(iframe).not.toBeNull()
    expect(iframe.getAttribute('src')).toBe(`https://www.youtube-nocookie.com/embed/${ID}?start=90`)
    expect(iframe.getAttribute('sandbox')).toBe(YOUTUBE_SANDBOX)
    expect(iframe.getAttribute('allow')).toBe(YOUTUBE_ALLOW)
    expect(iframe.getAttribute('referrerpolicy')).toBe(YOUTUBE_REFERRER_POLICY)
    expect(iframe.getAttribute('loading')).toBe('lazy')
    expect(iframe.getAttribute('title')).toBe('YouTube video starting at 1:30')
    const link = host.querySelector('a') as HTMLAnchorElement
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('passes applyPreview only an inert slot, never the iframe', async () => {
    const { applyPreview } = await renderFinal(false, 'youtube', `https://youtu.be/${ID}`)
    const slot = applyPreview.mock.calls[0][0] as HTMLElement

    expect(slot.id).toMatch(/^horizon-embed-/)
    expect(slot.querySelector('iframe')).toBeNull()
    expect(slot.children).toHaveLength(0)
  })

  it('shows the card link with target and rel, and the image with no-referrer', async () => {
    const { host } = await renderFinal(false, 'link-card', JSON.stringify(card))
    const link = host.querySelector('a.horizon-link-card') as HTMLAnchorElement
    const image = link.querySelector('img') as HTMLImageElement

    expect(link.getAttribute('href')).toBe(card.url)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(image.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(image.getAttribute('loading')).toBe('lazy')
    expect(image.getAttribute('alt')).toBe('Preview image from DEV Community')
  })

  it('removes the mounted image when it fails to load', async () => {
    const { host } = await renderFinal(false, 'link-card', JSON.stringify(card))
    const image = host.querySelector('img') as HTMLImageElement

    image.dispatchEvent(new Event('error'))

    expect(host.querySelector('img')).toBeNull()
    expect(host.querySelector('.horizon-link-card__title')?.textContent).toBe('A post')
  })

  it('mounts again when the panel is re-created', async () => {
    const { host } = await renderFinal(false, 'youtube', `https://youtu.be/${ID}`)
    const id = host.querySelector('.horizon-embed--slot')?.id

    host.innerHTML = `<div class="horizon-embed horizon-embed--slot" id="${id}"></div>`
    await flush()

    expect(host.querySelector('iframe')).not.toBeNull()
  })

  it('keeps hostile fences inert in the final DOM', async () => {
    const hostile: Array<[string, string]> = [
      ['youtube', 'https://evil.test/embed'],
      ['youtube', `https://youtube.com.evil.test/embed/${ID}`],
      ['link-card', JSON.stringify({ ...card, url: 'javascript:alert(1)' })],
      ['link-card', '{not json'],
      ['link-card', `{"url":"https://a.test","title":"${'x'.repeat(9000)}"}`],
    ]

    for (const [language, content] of hostile) {
      const { host } = await renderFinal(true, language, content)

      expect(host.querySelector('iframe')).toBeNull()
      expect(host.querySelector('img')).toBeNull()
      expect(host.querySelector('a')).toBeNull()
      expect(host.querySelector('[onerror], [onclick], script')).toBeNull()
    }
  })

  it('shows markup in a title as text and no handler in the final DOM', async () => {
    const title = '<img src=x onerror=alert(1)>'
    const { host } = await renderFinal(
      false,
      'link-card',
      JSON.stringify({ ...card, title, image_url: 'https://img.test/a.png?x="onerror="alert(1)' }),
    )

    expect(host.querySelector('.horizon-link-card__title')?.textContent).toBe(title)
    expect(host.querySelectorAll('img')).toHaveLength(1)
    expect(host.querySelector('img')?.getAttribute('onerror')).toBeNull()
    expect(host.querySelector('[onerror]')).toBeNull()
  })

  it('treats YouTube and a fence with extra words as the same embed kind', async () => {
    const upper = await renderFinal(false, 'YouTube', `https://youtu.be/${ID}`)
    const extra = await renderFinal(false, 'youtube extra', `https://youtu.be/${ID}`)

    expect(upper.host.querySelector('iframe')).not.toBeNull()
    expect(extra.host.querySelector('iframe')).not.toBeNull()
  })
})

describe('card host', () => {
  it('shows the real host when the site name differs', () => {
    const element = buildLinkCard({ ...card, url: 'https://evil.test/x', site_name: 'github.com' })

    expect(element?.querySelector('.horizon-link-card__site')?.textContent).toBe(
      'github.com (evil.test)',
    )
  })

  it('shows the site name alone when it is the host', () => {
    const element = buildLinkCard({
      ...card,
      url: 'https://www.github.com/x',
      site_name: 'GitHub.com',
    })

    expect(element?.querySelector('.horizon-link-card__site')?.textContent).toBe('GitHub.com')
  })
})

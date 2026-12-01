/**
 * DOM-only preview renderers for the `youtube` and `link-card` fenced blocks.
 *
 * Crepe would insert a string preview as HTML, so every renderer here returns an
 * `HTMLElement` built with `createElement`, `setAttribute` and `textContent`
 * from values that `embed-blocks.mjs` has just re-validated. There is no
 * `innerHTML`, and an iframe exists only for a valid YouTube block.
 */

import {
  embedKind,
  normalizeLinkCard,
  parseLinkCard,
  parseYouTubeUrl,
  youTubeEmbedSrc,
  youTubeWatchUrl,
} from '../../core/utils/embed-blocks.mjs'

type PreviewValue = null | string | HTMLElement

export type EmbedKind = 'video' | 'card'

export interface YouTubeEmbedInput {
  id: string
  start?: number
}

export interface LinkCardInput {
  url: string
  title?: string | null
  description?: string | null
  image_url?: string | null
  site_name?: string | null
}

export const YOUTUBE_SANDBOX =
  'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'
export const YOUTUBE_ALLOW = 'encrypted-media; picture-in-picture; fullscreen'
export const YOUTUBE_REFERRER_POLICY = 'strict-origin-when-cross-origin'
export const EXTERNAL_LINK_REL = 'noopener noreferrer'

const INVALID_COPY: Record<EmbedKind, string> = {
  video: "This video link isn't a YouTube address.",
  card: "This link card can't be shown.",
}

const formatStart = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`
}

const textElement = (tag: string, className: string, text: string): HTMLElement => {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text

  return element
}

export const buildInvalidEmbed = (kind: EmbedKind, readOnly: boolean): HTMLElement => {
  const shell = document.createElement('div')
  shell.className = 'horizon-embed horizon-embed--invalid'

  if (readOnly) {
    // Readers see nothing broken, and never the raw block text.
    shell.hidden = true
    return shell
  }

  shell.append(textElement('p', 'horizon-embed__note', INVALID_COPY[kind]))

  return shell
}

/**
 * The only path that creates an iframe. The input is re-validated through the
 * shared parser, so a hand-built object cannot smuggle in another host.
 */
export const buildYouTubeEmbed = (video: YouTubeEmbedInput): HTMLElement | null => {
  const parsed = parseYouTubeUrl(youTubeWatchUrl(video))

  if (!parsed) {
    return null
  }

  const wrapper = document.createElement('div')
  wrapper.className = 'horizon-embed horizon-embed--video'

  const iframe = document.createElement('iframe')
  iframe.setAttribute('src', youTubeEmbedSrc(parsed))
  iframe.setAttribute(
    'title',
    parsed.start ? `YouTube video starting at ${formatStart(parsed.start)}` : 'YouTube video',
  )
  iframe.setAttribute('loading', 'lazy')
  iframe.setAttribute('referrerpolicy', YOUTUBE_REFERRER_POLICY)
  iframe.setAttribute('sandbox', YOUTUBE_SANDBOX)
  iframe.setAttribute('allow', YOUTUBE_ALLOW)
  iframe.setAttribute('allowfullscreen', '')
  iframe.setAttribute('width', '560')
  iframe.setAttribute('height', '315')

  const link = document.createElement('a')
  link.className = 'horizon-embed__watch'
  link.setAttribute('href', youTubeWatchUrl(parsed))
  link.setAttribute('target', '_blank')
  link.setAttribute('rel', EXTERNAL_LINK_REL)
  link.textContent = 'Watch on YouTube'

  wrapper.append(iframe, link)

  return wrapper
}

/** A card as one link; the text is always text nodes, the image only over https. */
export const buildLinkCard = (input: LinkCardInput): HTMLElement | null => {
  const card = normalizeLinkCard(input)

  if (!card) {
    return null
  }

  const link = document.createElement('a')
  link.className = 'horizon-embed horizon-link-card'
  link.setAttribute('href', card.url)
  link.setAttribute('target', '_blank')
  link.setAttribute('rel', EXTERNAL_LINK_REL)

  if (card.image_url) {
    const image = document.createElement('img')
    image.className = 'horizon-link-card__image'
    image.setAttribute('src', card.image_url)
    image.setAttribute('alt', `Preview image from ${card.site_name}`)
    image.setAttribute('referrerpolicy', 'no-referrer')
    image.setAttribute('loading', 'lazy')
    image.setAttribute('decoding', 'async')
    image.setAttribute('width', '1200')
    image.setAttribute('height', '630')
    image.addEventListener('error', () => image.remove())
    link.append(image)
  }

  const body = document.createElement('span')
  body.className = 'horizon-link-card__body'
  body.append(
    textElement('span', 'horizon-link-card__title', card.title ?? new URL(card.url).hostname),
  )

  if (card.description) {
    body.append(textElement('span', 'horizon-link-card__description', card.description))
  }

  // The real host always shows, so a site name cannot dress up another address.
  const host = new URL(card.url).hostname
  const sameHost = card.site_name.toLowerCase().replace(/^www\./, '') === host.replace(/^www\./, '')
  body.append(
    textElement(
      'span',
      'horizon-link-card__site',
      sameHost ? card.site_name : `${card.site_name} (${host})`,
    ),
  )
  link.append(body)

  return link
}

export interface EmbedPreviewRendererOptions {
  readOnly: boolean
}

/*
 * Crepe runs every preview through `DOMPurify.sanitize` before inserting it, element or string
 * alike. The defaults drop `iframe` and strip `target`, `referrerpolicy`, `sandbox`, `allow` and
 * event listeners, so the real element cannot travel through `applyPreview`. Instead the preview
 * is an inert slot with an id no author text can influence, and the real element is mounted into
 * it once the panel has rendered (the way `mountSanitizedMermaidSvg` does for Mermaid). The
 * validators and the DOM-only builders are the only control on what gets mounted.
 */
const MOUNT_ATTEMPTS = 12
let slotSequence = 0

const newSlotId = (): string => {
  slotSequence += 1
  const random = globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2)

  return `horizon-embed-${slotSequence}-${random}`
}

export const buildEmbedSlot = (id: string): HTMLElement => {
  const slot = document.createElement('div')
  slot.className = 'horizon-embed horizon-embed--slot'
  slot.id = id

  return slot
}

/**
 * Fills the slot as soon as it is in the document, and again whenever Crepe re-creates the panel
 * (toggling code and preview re-sanitizes the stored shell). Stops when the slot is gone for good.
 */
export const mountEmbedWhenReady = (id: string, build: () => HTMLElement | null): void => {
  const fill = (): boolean => {
    const slot = document.getElementById(id)

    if (!slot) {
      return false
    }

    if (!slot.firstElementChild) {
      const element = build()

      if (element) {
        slot.replaceChildren(element)
      }
    }

    return true
  }

  const watch = () => {
    const observer = new MutationObserver(() => {
      if (!fill()) {
        observer.disconnect()
      }
    })

    observer.observe(document.body, { childList: true, subtree: true })
  }

  let attempts = 0
  const tryMount = () => {
    if (fill()) {
      watch()
      return
    }

    attempts += 1

    if (attempts < MOUNT_ATTEMPTS) {
      requestAnimationFrame(tryMount)
    }
  }

  requestAnimationFrame(tryMount)
}

export const createEmbedPreviewRenderer = ({ readOnly }: EmbedPreviewRendererOptions) => {
  return (
    language: string,
    content: string,
    applyPreview: (value: PreviewValue) => void,
  ): void | null => {
    const kind = embedKind(language)

    if (!kind) {
      return null
    }

    const build =
      kind === 'video'
        ? () => {
            const video = parseYouTubeUrl(content)
            return video ? buildYouTubeEmbed(video) : null
          }
        : () => {
            const card = parseLinkCard(content)
            return card ? buildLinkCard(card) : null
          }

    // An invalid block carries no iframe, link or image, so it needs no mounting.
    if (!build()) {
      applyPreview(buildInvalidEmbed(kind, readOnly))
      return
    }

    const id = newSlotId()
    applyPreview(buildEmbedSlot(id))
    mountEmbedWhenReady(id, build)
  }
}

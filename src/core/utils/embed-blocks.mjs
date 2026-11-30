// Shared rules for the two fenced embed blocks (`youtube` and `link-card`).
// Used by the editor/reader renderers and by the SEO gateway, so every surface
// validates the same way. Every render re-validates; nothing here trusts storage.

export const EMBED_LANGUAGES = { video: 'youtube', card: 'link-card' };

const MAX_URL_LENGTH = 2048;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 300;
const MAX_SITE = 100;
const MAX_START_SECONDS = 86400;
const MAX_CARD_BODY = 8192;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/**
 * Which embed a fence info string names: its first token, lowercased, so
 * `YouTube` and `youtube extra` agree in the app and the gateway.
 * @param {unknown} language
 * @returns {'video' | 'card' | null}
 */
export const embedKind = (language) => {
  const token = String(language ?? '')
    .trim()
    .split(/\s+/)[0]
    .toLowerCase();

  if (token === EMBED_LANGUAGES.video) return 'video';
  if (token === EMBED_LANGUAGES.card) return 'card';
  return null;
};

/**
 * @param {string} value
 * @returns {string}
 */
const stripControlCharacters = (value) =>
  Array.from(value)
    .map((character) => {
      const code = character.charCodeAt(0);
      return code <= 0x1f || code === 0x7f ? ' ' : character;
    })
    .join('');

/**
 * Plain text only: control characters removed, whitespace collapsed, capped by
 * code points. Markup stays as literal characters (callers render text nodes).
 * @param {unknown} value
 * @param {number} max
 * @returns {string | undefined}
 */
export const cleanText = (value, max) => {
  if (typeof value !== 'string') {
    return undefined;
  }

  const collapsed = stripControlCharacters(value)
    .replace(/\p{Cf}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!collapsed) {
    return undefined;
  }

  return Array.from(collapsed).slice(0, max).join('');
};

/**
 * @param {string} value
 * @returns {boolean} true for whitespace and control characters
 */
const hasUnsafeCharacter = (value) =>
  Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code <= 0x20 || code === 0x7f;
  });

/**
 * Parses an absolute http(s) address with no user info and no explicit port.
 * @param {unknown} value
 * @param {{ httpsOnly?: boolean }} [options]
 * @returns {URL | null}
 */
const parseSafeUrl = (value, { httpsOnly = false } = {}) => {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.trim();

  if (!text || text.length > MAX_URL_LENGTH || hasUnsafeCharacter(text)) {
    return null;
  }

  let url;

  try {
    url = new URL(text);
  } catch {
    return null;
  }

  const protocolAllowed = httpsOnly
    ? url.protocol === 'https:'
    : url.protocol === 'https:' || url.protocol === 'http:';

  if (!protocolAllowed || url.username || url.password || url.port || !url.hostname) {
    return null;
  }

  return url;
};

/**
 * @param {unknown} value
 * @returns {string | null} the normalised address, or null
 */
export const validateHttpUrl = (value) => parseSafeUrl(value)?.href ?? null;

/**
 * @param {unknown} value
 * @returns {string | null} the normalised https address, or null
 */
export const validateHttpsUrl = (value) => parseSafeUrl(value, { httpsOnly: true })?.href ?? null;

/**
 * @param {string | null} value
 * @returns {number | undefined}
 */
const parseStart = (value) => {
  if (!value) {
    return undefined;
  }

  let seconds;

  if (/^\d+$/.test(value)) {
    seconds = Number(value);
  } else {
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);

    if (!match || (!match[1] && !match[2] && !match[3])) {
      return undefined;
    }

    seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  }

  return seconds > 0 && seconds <= MAX_START_SECONDS ? seconds : undefined;
};

/**
 * @param {unknown} text one line holding a YouTube address
 * @returns {{ id: string, start?: number } | null}
 */
export const parseYouTubeUrl = (text) => {
  if (typeof text !== 'string') {
    return null;
  }

  const line = text.trim();

  if (!line || /[\r\n]/.test(line)) {
    return null;
  }

  const url = parseSafeUrl(line);

  if (!url || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  let id = null;

  if (url.hostname.toLowerCase() === 'youtu.be') {
    id = segments.length === 1 ? segments[0] : null;
  } else if (segments.length === 1 && segments[0] === 'watch') {
    id = url.searchParams.get('v');
  } else if (segments.length === 2 && ['embed', 'shorts', 'live'].includes(segments[0])) {
    id = segments[1];
  }

  if (!id || !YOUTUBE_ID.test(id)) {
    return null;
  }

  const start = parseStart(url.searchParams.get('t')) ?? parseStart(url.searchParams.get('start'));

  return start === undefined ? { id } : { id, start };
};

/**
 * @param {{ id: string, start?: number }} video
 * @returns {string}
 */
export const youTubeWatchUrl = ({ id, start }) =>
  `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}` : ''}`;

/**
 * Always the privacy-enhanced domain.
 * @param {{ id: string, start?: number }} video
 * @returns {string}
 */
export const youTubeEmbedSrc = ({ id, start }) =>
  `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ''}`;

/**
 * @typedef {{ url: string, title?: string, description?: string, image_url?: string, site_name: string }} LinkCard
 */

/**
 * @param {unknown} text the block body (one JSON line)
 * @returns {LinkCard | null}
 */
export const parseLinkCard = (text) => {
  if (typeof text !== 'string' || text.length > MAX_CARD_BODY) {
    return null;
  }

  let data;

  try {
    data = JSON.parse(text.trim());
  } catch {
    return null;
  }

  return normalizeLinkCard(data);
};

/**
 * Validates an object (a parsed block or an API response) into a card.
 * @param {unknown} data
 * @returns {LinkCard | null}
 */
export const normalizeLinkCard = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }

  const record = /** @type {Record<string, unknown>} */ (data);
  const parsedUrl = parseSafeUrl(record.url);

  if (!parsedUrl) {
    return null;
  }

  /** @type {LinkCard} */
  const card = {
    url: parsedUrl.href,
    site_name: cleanText(record.site_name, MAX_SITE) ?? parsedUrl.hostname,
  };
  const title = cleanText(record.title, MAX_TITLE);
  const description = cleanText(record.description, MAX_DESCRIPTION);
  const imageUrl = validateHttpsUrl(record.image_url);

  if (title) {
    card.title = title;
  }

  if (description) {
    card.description = description;
  }

  if (imageUrl) {
    card.image_url = imageUrl;
  }

  return card;
};

/**
 * One line of JSON with a fixed key order; a `{` start can never close a fence.
 * @param {unknown} preview
 * @returns {string | null} null when the preview is not a valid card
 */
export const serializeLinkCard = (preview) => {
  const card = normalizeLinkCard(preview);

  if (!card) {
    return null;
  }

  return JSON.stringify({
    url: card.url,
    title: card.title ?? null,
    description: card.description ?? null,
    image_url: card.image_url ?? null,
    site_name: card.site_name,
  });
};

import { resolve, sep } from 'node:path';
import {
  decodePublicPostCode,
  encodePublicPostId,
  resolvePublicPostRouteSegment,
  toPublicPostPath,
} from '../../src/core/utils/public-post-code.mjs';
import {
  authorCanonicalRedirect,
  decodePublicAuthorCode,
  encodePublicAuthorId,
  legacyAuthorSlug,
  parseAuthorRouteSegment,
  slugifyAuthorName,
  toPublicAuthorPath,
} from '../../src/core/utils/public-author-code.mjs';
import {
  TAG_SITEMAP_MIN_POSTS,
  decodePublicTagSegment,
  normalizeTagKey,
  resolvePublicTagKey,
  tagResultBelongsToTag,
  toPublicTagPath,
} from '../../src/core/utils/public-tag-path.mjs';
import {
  OG_LOCALE_BY_LANGUAGE,
  POST_LANGUAGES,
  normalizePostLanguage,
} from '../../src/core/utils/post-language.mjs';
import {
  TOPIC_SITEMAP_MIN_POSTS,
  isTopicSlug,
  resolvePublicTopicSegment,
  toPublicTopicPath,
  toTopicApiPath,
  topicResultBelongsToTopic,
} from '../../src/core/utils/public-topic-path.mjs';

export {
  OG_LOCALE_BY_LANGUAGE,
  POST_LANGUAGES,
  TAG_SITEMAP_MIN_POSTS,
  TOPIC_SITEMAP_MIN_POSTS,
  authorCanonicalRedirect,
  decodePublicAuthorCode,
  decodePublicPostCode,
  decodePublicTagSegment,
  encodePublicAuthorId,
  encodePublicPostId,
  isTopicSlug,
  legacyAuthorSlug,
  normalizePostLanguage,
  normalizeTagKey,
  parseAuthorRouteSegment,
  resolvePublicPostRouteSegment,
  resolvePublicTagKey,
  resolvePublicTopicSegment,
  slugifyAuthorName,
  tagResultBelongsToTag,
  toPublicAuthorPath,
  toPublicPostPath,
  toPublicTagPath,
  toPublicTopicPath,
  toTopicApiPath,
  topicResultBelongsToTopic,
};

const PRIVATE_PATHS = new Set([
  '/login',
  '/login/callback',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/oauth/authorize',
  '/blog-editor',
  '/analytics',
  '/notifications',
]);

// The gateway's page sizes, one value each. The listing pages (server.mjs) and
// the sitemap (feeds.mjs) both paginate by these, so a sitemap entry can never
// point at a page the gateway would not serve.
export const BLOG_PAGE_SIZE = 9;
export const AUTHOR_PAGE_SIZE = 6;

const STATIC_PATHS = new Set(['/about', '/contact', '/cv', '/write']);
const TRACKING_QUERY = /^(utm_.+|fbclid|gclid|ref)$/i;
const SERIES_PATH = /^\/series\/([\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*)\/?$/u;

export const firstForwardedValue = (value) => {
  const raw = Array.isArray(value) ? value[0] : value;
  return String(raw || '')
    .split(',')[0]
    .trim();
};

export const slugify = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const getRequestOrigin = (_request, config) => config.siteUrl;

export const toCanonicalUrl = (origin, canonicalPath) =>
  new URL(canonicalPath, `${String(origin).replace(/\/+$/, '')}/`).toString();

export const toPublicSeriesPath = (slug) => `/series/${encodeURIComponent(String(slug))}`;

const noindexForQuery = (searchParams, allowedKeys = new Set()) => {
  for (const key of searchParams.keys()) {
    if (!allowedKeys.has(key) || TRACKING_QUERY.test(key)) {
      return true;
    }
  }
  return false;
};

const parsePage = (searchParams) => {
  const values = searchParams.getAll('page');
  if (values.length === 0) return { page: 1, valid: true };
  if (values.length !== 1 || !/^\d+$/.test(values[0])) return { page: 1, valid: false };

  const page = Number(values[0]);
  return { page, valid: Number.isSafeInteger(page) && page > 0 };
};

const canonicalPagePath = (pathname, page) => (page > 1 ? `${pathname}?page=${page}` : pathname);

const decodePathname = (pathname) => {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
};

export const classifyRoute = (url) => {
  const pathname = decodePathname(url.pathname);
  if (!pathname || pathname.includes('\0')) {
    return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
  }

  if (pathname === '/robots.txt') {
    return { kind: 'robots', indexing: 'noindex-nofollow', canonicalPath: undefined };
  }
  if (pathname === '/sitemap.xml') {
    return { kind: 'sitemap', indexing: 'noindex-nofollow', canonicalPath: undefined };
  }
  if (pathname === '/feed.xml') {
    const languages = url.searchParams.getAll('lang');
    if (languages.length === 0) {
      return {
        kind: 'feed',
        language: undefined,
        indexing: 'noindex-nofollow',
        canonicalPath: undefined,
      };
    }
    if (languages.length === 1 && POST_LANGUAGES.includes(languages[0])) {
      return {
        kind: 'feed',
        language: languages[0],
        indexing: 'noindex-nofollow',
        canonicalPath: undefined,
      };
    }
    return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
  }

  const imageMatch = pathname.match(/^\/seo\/post-image\/(\d+)\/?$/);
  if (imageMatch && Number(imageMatch[1]) > 0) {
    return {
      kind: 'image',
      id: imageMatch[1],
      indexing: 'noindex-nofollow',
      canonicalPath: undefined,
    };
  }

  if (
    PRIVATE_PATHS.has(pathname) ||
    pathname === '/series/manage' ||
    pathname === '/series/manage/' ||
    pathname === '/notifications/' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/profile/') ||
    pathname.startsWith('/analytics/') ||
    pathname.startsWith('/blog-editor/')
  ) {
    return { kind: 'private', indexing: 'noindex-nofollow', canonicalPath: undefined };
  }

  if (pathname === '/') {
    return {
      kind: 'home',
      indexing: url.search ? 'noindex-follow' : 'index-follow',
      canonicalPath: '/',
    };
  }

  if (pathname === '/blog' || pathname === '/blog/') {
    const { page, valid } = parsePage(url.searchParams);
    if (!valid) {
      return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
    }

    const duplicate = noindexForQuery(url.searchParams, new Set(['page']));
    return {
      kind: 'archive',
      page,
      indexing: duplicate ? 'noindex-follow' : 'index-follow',
      canonicalPath: duplicate ? '/blog' : canonicalPagePath('/blog', page),
    };
  }

  if (pathname === '/series' || pathname === '/series/') {
    const { page, valid } = parsePage(url.searchParams);
    if (!valid) {
      return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
    }

    const duplicate = noindexForQuery(url.searchParams, new Set(['page']));
    return {
      kind: 'series-index',
      page,
      indexing: duplicate ? 'noindex-follow' : 'index-follow',
      canonicalPath: duplicate ? '/series' : canonicalPagePath('/series', page),
    };
  }

  const seriesMatch = pathname.match(SERIES_PATH);
  if (seriesMatch && seriesMatch[1] !== 'manage') {
    const canonicalPath = `/series/${seriesMatch[1]}`;
    return {
      kind: 'series',
      slug: seriesMatch[1],
      indexing: url.search ? 'noindex-follow' : 'index-follow',
      canonicalPath,
    };
  }

  const articleMatch = pathname.match(/^\/blog\/([^/]+)\/?$/);
  const articleRoute = articleMatch ? resolvePublicPostRouteSegment(articleMatch[1]) : undefined;
  if (articleRoute) {
    return {
      kind: articleRoute.legacy ? 'legacy-article' : 'article',
      id: articleRoute.id,
      indexing: articleRoute.legacy
        ? 'noindex-nofollow'
        : url.search
          ? 'noindex-follow'
          : 'index-follow',
      canonicalPath: articleRoute.canonicalPath,
    };
  }

  const authorMatch = pathname.match(/^\/authors\/([^/]+)\/?$/);
  const authorRoute = authorMatch ? parseAuthorRouteSegment(authorMatch[1]) : undefined;
  if (authorRoute) {
    const { page, valid } = parsePage(url.searchParams);
    if (!valid) {
      return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
    }

    const duplicate = noindexForQuery(url.searchParams, new Set(['page']));
    // The canonical path is known only once the author's name has been fetched.
    return {
      kind: 'author',
      ...authorRoute,
      segment: authorMatch[1].replace(/\/+$/, ''),
      search: url.search,
      page,
      indexing: duplicate ? 'noindex-follow' : 'index-follow',
      canonicalPath: undefined,
    };
  }

  // The tag segment is read from the path as sent, not from the decoded `pathname`
  // above: a tag may contain an encoded slash (`a%2Fb`), which decoding first would
  // turn into a second path segment. A malformed percent sequence never gets here,
  // because the decode above already refused it.
  const requestedTag = decodePublicTagSegment(url.pathname.match(/^\/tags\/([^/]+)\/?$/)?.[1]);
  if (requestedTag !== undefined) {
    // The tag is its key. A name with no key, a comma (the backend reads it as an
    // OR list) or more than the backend's limit is not a tag at all.
    const tag = resolvePublicTagKey(requestedTag);
    const { page, valid } = parsePage(url.searchParams);
    if (tag === undefined || !valid) {
      return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
    }

    if (tag !== requestedTag) {
      // Built from the key, never from the request, so it stays a path on this site.
      return {
        kind: 'tag-redirect',
        indexing: 'noindex-nofollow',
        canonicalPath: `${toPublicTagPath(tag)}${url.search}`,
      };
    }

    const duplicate = noindexForQuery(url.searchParams, new Set(['page']));
    const tagPath = toPublicTagPath(tag);
    return {
      kind: 'tag',
      tag,
      page,
      indexing: duplicate ? 'noindex-follow' : 'index-follow',
      canonicalPath: duplicate ? tagPath : canonicalPagePath(tagPath, page),
    };
  }

  // The topic segment is read from the path as sent, like the tag segment above, so
  // an encoded slash cannot become a second segment. A segment that is not a slug
  // (including CR, LF, backslashes and slashes) is not found without a backend call.
  const topicMatch = url.pathname.match(/^\/topics\/([^/]+)(\/)?$/);
  if (topicMatch) {
    const resolved = resolvePublicTopicSegment(topicMatch[1]);
    const { page, valid } = parsePage(url.searchParams);
    if (!resolved || !valid) {
      return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
    }

    const topicPath = toPublicTopicPath(resolved.slug);
    if (resolved.redirect || topicMatch[2]) {
      // Built from the slug, never from the request, so it stays a path on this site.
      return {
        kind: 'topic-redirect',
        indexing: 'noindex-nofollow',
        canonicalPath: `${topicPath}${url.search}`,
      };
    }

    const duplicate = noindexForQuery(url.searchParams, new Set(['page']));
    return {
      kind: 'topic',
      slug: resolved.slug,
      page,
      indexing: duplicate ? 'noindex-follow' : 'index-follow',
      canonicalPath: duplicate ? topicPath : canonicalPagePath(topicPath, page),
    };
  }

  if (STATIC_PATHS.has(pathname)) {
    return {
      kind: 'static',
      route: pathname.slice(1),
      indexing: url.search ? 'noindex-follow' : 'index-follow',
      canonicalPath: pathname,
    };
  }

  if (/\.[a-z0-9]{1,12}$/i.test(pathname)) {
    return { kind: 'asset', indexing: 'noindex-nofollow', canonicalPath: undefined };
  }

  return { kind: 'not-found', indexing: 'noindex-nofollow', canonicalPath: undefined };
};

export const getSafeAssetPath = (distDir, pathname) => {
  const decoded = decodePathname(pathname);
  if (!decoded || decoded.includes('\0')) return undefined;

  const root = resolve(distDir);
  const assetPath = resolve(root, `.${decoded.startsWith('/') ? decoded : `/${decoded}`}`);
  return assetPath === root || assetPath.startsWith(`${root}${sep}`) ? assetPath : undefined;
};

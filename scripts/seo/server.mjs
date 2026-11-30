import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BackendError, createBackendClient } from './backend.mjs';
import { createSeoConfig } from './config.mjs';
import { buildExcerpt } from './content.mjs';
import { renderRobots, renderRss, renderSitemap } from './feeds.mjs';
import {
  createArticleSchemas,
  createAuthorSchemas,
  createBlogSchemas,
  createPageMetadata,
  createSiteSchemas,
  createTagSchemas,
  createTopicSchemas,
  renderHead,
} from './metadata.mjs';
import {
  injectDocument,
  renderArchive,
  renderArticle,
  renderAuthor,
  renderErrorPage,
  renderHome,
  renderPrivateShell,
  renderSeries,
  renderSeriesIndex,
  renderStaticPage,
  renderTag,
  renderTopic,
} from './render.mjs';
import {
  AUTHOR_PAGE_SIZE,
  BLOG_PAGE_SIZE,
  OG_LOCALE_BY_LANGUAGE,
  TAG_SITEMAP_MIN_POSTS,
  TOPIC_SITEMAP_MIN_POSTS,
  authorCanonicalRedirect,
  classifyRoute,
  getRequestOrigin,
  getSafeAssetPath,
  tagResultBelongsToTag,
  toPublicTagPath,
  toPublicTopicPath,
  topicResultBelongsToTopic,
} from './urls.mjs';

const TOPIC_DESCRIPTION_MAX = 160;

// An original address on this site's own host would point the canonical back at Horizon, possibly
// at a legacy URL that itself redirects here: a loop. Only another host is a real original.
const isOwnHost = (address, ...siteUrls) => {
  try {
    const host = new URL(address).hostname.toLowerCase();
    return siteUrls.some((siteUrl) => new URL(siteUrl).hostname.toLowerCase() === host);
  } catch {
    return false;
  }
};

// The topic's description cut at a word boundary within the meta limit.
const topicMetaDescription = (description) => {
  const text = buildExcerpt(description, Number.MAX_SAFE_INTEGER);
  if (text.length <= TOPIC_DESCRIPTION_MAX) return text;
  const cut = text.slice(0, TOPIC_DESCRIPTION_MAX - 3);
  const boundary = cut.lastIndexOf(' ');
  return `${(boundary > 0 ? cut.slice(0, boundary) : cut).trimEnd()}...`;
};

const moduleDir = fileURLToPath(new URL('.', import.meta.url));
const defaultRootDir = resolve(moduleDir, '../..');

const MIME_TYPES = new Map([
  ['.avif', 'image/avif'],
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

// `scripts/compress-assets.mjs` writes a `.br` and `.gz` sibling for each of
// these at build time. The origin's uplink is the bottleneck, so the encoded
// copy is what should cross it - see `serveAsset`.
const COMPRESSIBLE_EXTENSIONS = new Set([
  '.css',
  '.html',
  '.js',
  '.json',
  '.map',
  '.mjs',
  '.svg',
  '.txt',
  '.webmanifest',
  '.xml',
]);

// Those siblings are an encoding of another asset, never an asset of their own:
// serving `/assets/x.js.br` directly would hand the client a brotli stream with
// no `content-encoding`, so it is a 404 like any other unknown path.
const ENCODED_EXTENSIONS = new Set(['.br', '.gz']);

const ALLOWED_PROXY_IMAGE_TYPES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/svg+xml',
  'image/webp',
]);
const MAX_IMAGE_REDIRECTS = 3;
const CRAWLER_USER_AGENT =
  /\b(?:googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|applebot|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|semrushbot|ahrefsbot|gptbot)\b/i;

const STATIC_METADATA = {
  about: {
    title: 'About Horizon and Connor Tran',
    description:
      'Learn about Horizon, Connor Tran, and the ideas behind this writing about engineering, technology, and personal growth.',
  },
  contact: {
    title: 'Contact Connor Tran',
    description:
      'Contact Connor Tran about backend engineering, software architecture, writing, or Horizon.',
  },
  // Page copy lives in src/features/write/write.copy.ts; keep this description in step by hand.
  write: {
    title: 'Write on Horizon',
    description:
      'Write long-form blogs and series on Horizon, see who reads them, and draft with your own AI agent.',
  },
  cv: {
    title: 'Connor Tran - Backend Engineer CV',
    description:
      'Professional experience, projects, and technical background for Connor Tran, a backend engineer in Ho Chi Minh City.',
  },
};

const securityHeaders = (config) => ({
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': `default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' ${config.backendHosts.join(' ')}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; frame-src https://www.youtube-nocookie.com`,
});

const isFile = async (path) => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

// `br;q=0` is a client saying "not this one", so a zero quality is a rejection
// rather than a preference.
const parseAcceptedEncodings = (value) => {
  const raw = Array.isArray(value) ? value.join(',') : String(value || '');
  const accepted = new Set();

  for (const part of raw.split(',')) {
    const [token, ...parameters] = part.split(';').map((piece) => piece.trim());
    if (!token) continue;

    const quality = parameters
      .map((parameter) => parameter.match(/^q=(.*)$/i))
      .find(Boolean)?.[1];
    if (quality !== undefined && Number(quality) === 0) continue;

    accepted.add(token.toLowerCase());
  }

  return accepted;
};

const writeResponse = (request, response, status, headers, body = '') => {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  response.writeHead(status, {
    ...headers,
    'content-length': String(payload.byteLength),
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  response.end(payload);
};

const redirectResponse = (request, response, location, config, status = 302) =>
  writeResponse(
    request,
    response,
    status,
    {
      ...securityHeaders(config),
      location,
      'cache-control': 'public, max-age=300',
      'content-type': 'text/plain; charset=utf-8',
    },
    `Redirecting to ${location}`,
  );

const withDescriptions = (posts) =>
  posts.map((post) => ({
    ...post,
    description:
      post.description || buildExcerpt(post.contentMarkdown) || 'Read this Horizon article.',
  }));

const pagePath = (basePath, page) => (page > 1 ? `${basePath}?page=${page}` : basePath);

const normalizeContentType = (value) =>
  String(value || '')
    .split(';', 1)[0]
    .trim()
    .toLowerCase();

const isCrawlerRequest = (request) => {
  const value = request.headers['user-agent'];
  const userAgent = Array.isArray(value) ? value.join(' ') : String(value || '');
  return CRAWLER_USER_AGENT.test(userAgent);
};

const getAllowedImageRedirect = (location, sourceUrl, config) => {
  if (!location) return undefined;

  try {
    const target = new URL(location, sourceUrl);
    return target.protocol === 'https:' && config.allowedImageHosts.has(target.hostname)
      ? target.toString()
      : undefined;
  } catch {
    return undefined;
  }
};

const readBoundedBody = async (source, maxBytes) => {
  if (!source.body) return Buffer.alloc(0);

  const reader = source.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks, total);
};

export const createSeoServer = ({
  config,
  distDir,
  backend,
  fetchImpl = globalThis.fetch,
  logger = console,
}) => {
  const indexPromise = readFile(resolve(distDir, 'index.html'), 'utf8');

  const renderHtml = async (request, response, policy, origin) => {
    const indexHtml = await indexPromise;
    let status = 200;
    let bodyHtml;
    let metadataInput;

    try {
      if (policy.kind === 'home') {
        const result = await backend.listPublishedPostSummaries({ page: 1, limit: 9 });
        const posts = withDescriptions(result.posts);
        bodyHtml = renderHome({ posts });
        metadataInput = {
          title: config.siteName,
          description: config.siteDescription,
          canonicalPath: policy.canonicalPath,
          indexing: policy.indexing,
          type: 'website',
          jsonLd: createSiteSchemas({ config, origin }),
        };
      } else if (policy.kind === 'archive') {
        const result = await backend.listPublishedPostSummaries({
          page: policy.page,
          limit: BLOG_PAGE_SIZE,
        });
        const totalPages = Math.max(1, Math.ceil(result.total / result.limit));
        if (policy.page > totalPages) {
          throw new BackendError('Archive page not found', { status: 404, transient: false });
        }
        const posts = withDescriptions(result.posts);
        bodyHtml = renderArchive({
          posts,
          page: policy.page,
          total: result.total,
          totalPages,
        });
        metadataInput = {
          title: policy.page > 1 ? `Blog - Page ${policy.page}` : 'Blog',
          description:
            'Browse Horizon articles about backend engineering, software architecture, technology, and personal growth.',
          canonicalPath: policy.canonicalPath,
          indexing: policy.indexing,
          type: 'website',
          previousUrl:
            policy.page > 1 ? pagePath('/blog', Math.max(1, policy.page - 1)) : undefined,
          nextUrl: policy.page < totalPages ? pagePath('/blog', policy.page + 1) : undefined,
          jsonLd: createBlogSchemas({ config, origin, posts }),
        };
      } else if (policy.kind === 'series-index') {
        const result = await backend.listPublicSeries({ page: policy.page, limit: 9 });
        const totalPages = Math.max(1, result.totalPages || Math.ceil(result.total / result.limit));
        if (policy.page > totalPages) {
          throw new BackendError('Series page not found', { status: 404, transient: false });
        }
        bodyHtml = renderSeriesIndex({
          series: result.items,
          page: policy.page,
          total: result.total,
          totalPages,
        });
        metadataInput = {
          title: policy.page > 1 ? `Series - Page ${policy.page}` : 'Series',
          description:
            'Browse connected Horizon blogs arranged by their authors to be read in order.',
          canonicalPath: policy.canonicalPath,
          indexing: policy.indexing,
          type: 'website',
          previousUrl:
            policy.page > 1 ? pagePath('/series', Math.max(1, policy.page - 1)) : undefined,
          nextUrl: policy.page < totalPages ? pagePath('/series', policy.page + 1) : undefined,
          jsonLd: createSiteSchemas({ config, origin }),
        };
      } else if (policy.kind === 'series') {
        const series = await backend.getPublicSeries(policy.slug);
        bodyHtml = renderSeries(series);
        metadataInput = {
          title: series.title,
          description:
            series.description ||
            `Read ${series.partCount} connected blogs in the ${series.title} Series on Horizon.`,
          canonicalPath: policy.canonicalPath,
          indexing: policy.indexing,
          type: 'website',
          author: series.author.name,
          tags: [...new Set(series.parts.flatMap((part) => part.tags))],
          jsonLd: createSiteSchemas({ config, origin }),
        };
      } else if (policy.kind === 'article') {
        const normalized = await backend.getPublishedPost(policy.id);
        const post = {
          ...normalized,
          description: buildExcerpt(normalized.contentMarkdown) || 'Read this Horizon article.',
        };
        bodyHtml = renderArticle(post);
        metadataInput = {
          title: post.title,
          description: post.description,
          canonicalPath: policy.canonicalPath,
          canonicalOverride:
            post.originalUrl && !isOwnHost(post.originalUrl, origin, config.siteUrl)
              ? post.originalUrl
              : undefined,
          indexing: policy.indexing,
          type: 'article',
          imageUrl: `${origin}/seo/post-image/${post.id}`,
          publishedTime: post.createdAt,
          modifiedTime: post.updatedAt,
          author: post.author.name,
          tags: post.tags,
          locale: OG_LOCALE_BY_LANGUAGE[post.language],
          jsonLd: createArticleSchemas({ config, origin, post }),
        };
      } else if (policy.kind === 'author') {
        const author = await backend.resolveAuthor(policy, {
          page: policy.page,
          limit: AUTHOR_PAGE_SIZE,
        });
        const canonicalAuthorUrl = authorCanonicalRedirect(
          policy.segment,
          author.id,
          author.name,
          policy.search,
        );
        if (canonicalAuthorUrl) {
          redirectResponse(request, response, canonicalAuthorUrl, config, 301);
          return;
        }
        const duplicateAuthorUrl = policy.indexing === 'noindex-follow';
        author.posts = withDescriptions(author.posts);
        const totalPages = Math.max(1, Math.ceil(author.total / author.limit));
        bodyHtml = renderAuthor(author);
        metadataInput = {
          title:
            policy.page > 1
              ? `${author.name} - Author - Page ${policy.page}`
              : `${author.name} - Author`,
          description: author.bio || `Published writing by ${author.name} on Horizon.`,
          canonicalPath: duplicateAuthorUrl ? author.path : pagePath(author.path, policy.page),
          indexing: policy.indexing,
          type: 'profile',
          previousUrl:
            policy.page > 1 ? pagePath(author.path, Math.max(1, policy.page - 1)) : undefined,
          nextUrl: policy.page < totalPages ? pagePath(author.path, policy.page + 1) : undefined,
          jsonLd: [
            ...createSiteSchemas({ config, origin }),
            ...createAuthorSchemas({ config, origin, author }),
          ],
        };
      } else if (policy.kind === 'tag') {
        const result = await backend.listTagPostSummaries(policy.tag, {
          page: policy.page,
          limit: BLOG_PAGE_SIZE,
        });
        // The summaries `total` decides, never the tag list's `usage_count`, which
        // can be a week stale. A tag with no published post is not a page.
        const totalPages = Math.ceil(result.total / BLOG_PAGE_SIZE);
        // The backend ignores a tag it cannot resolve and returns the whole archive.
        if (
          result.total === 0 ||
          policy.page > totalPages ||
          !tagResultBelongsToTag(policy.tag, result.posts)
        ) {
          throw new BackendError('Tag page not found', { status: 404, transient: false });
        }
        const tagPath = toPublicTagPath(policy.tag);
        const posts = withDescriptions(result.posts);
        bodyHtml = renderTag({
          tag: policy.tag,
          posts,
          page: policy.page,
          total: result.total,
          totalPages,
        });
        metadataInput = {
          title:
            policy.page > 1
              ? `#${policy.tag} - Tag - Page ${policy.page}`
              : `#${policy.tag} - Tag`,
          description: `${result.total} blog${result.total === 1 ? '' : 's'} tagged ${policy.tag} on Horizon.`,
          canonicalPath: policy.canonicalPath,
          // A thin tag stays out of the index; the sitemap lists the same threshold.
          indexing:
            policy.indexing === 'index-follow' && result.total < TAG_SITEMAP_MIN_POSTS
              ? 'noindex-follow'
              : policy.indexing,
          type: 'website',
          previousUrl:
            policy.page > 1 ? pagePath(tagPath, Math.max(1, policy.page - 1)) : undefined,
          nextUrl: policy.page < totalPages ? pagePath(tagPath, policy.page + 1) : undefined,
          jsonLd: createTagSchemas({
            config,
            origin,
            tag: policy.tag,
            total: result.total,
            posts,
          }),
        };
      } else if (policy.kind === 'topic') {
        // Two cached backend calls, in parallel. The topic call decides what the
        // page is: a result is the topic's only when that call succeeded for this
        // slug, and its failure (404 or 503) wins over the list's.
        const [topicResult, listResult] = await Promise.allSettled([
          backend.getPublicTopic(policy.slug),
          backend.listTopicPostSummaries(policy.slug, {
            page: policy.page,
            limit: BLOG_PAGE_SIZE,
          }),
        ]);
        if (topicResult.status === 'rejected') throw topicResult.reason;
        if (listResult.status === 'rejected') throw listResult.reason;
        const topic = topicResult.value;
        const result = listResult.value;
        const totalPages = Math.max(1, Math.ceil(result.total / BLOG_PAGE_SIZE));
        // The backend ignores a topic it cannot resolve in older deployments and
        // returns the whole archive; never render that under a topic URL.
        if (
          topic.slug !== policy.slug ||
          policy.page > totalPages ||
          !topicResultBelongsToTopic(policy.slug, result.posts)
        ) {
          throw new BackendError('Topic page not found', { status: 404, transient: false });
        }
        const topicPath = toPublicTopicPath(policy.slug);
        const posts = withDescriptions(result.posts);
        bodyHtml = renderTopic({
          topic,
          posts,
          page: policy.page,
          total: result.total,
          totalPages,
        });
        metadataInput = {
          title:
            policy.page > 1
              ? `${topic.name} - Topic - Page ${policy.page}`
              : `${topic.name} - Topic`,
          description:
            topicMetaDescription(topic.description) ||
            `${result.total} blog${result.total === 1 ? '' : 's'} in ${topic.name} on Horizon.`,
          canonicalPath: policy.canonicalPath,
          // A hidden topic and an empty one stay out of the index; the sitemap lists
          // neither.
          indexing:
            policy.indexing === 'index-follow' &&
            (topic.hidden || result.total < TOPIC_SITEMAP_MIN_POSTS)
              ? 'noindex-follow'
              : policy.indexing,
          type: 'website',
          previousUrl:
            policy.page > 1 ? pagePath(topicPath, Math.max(1, policy.page - 1)) : undefined,
          nextUrl: policy.page < totalPages ? pagePath(topicPath, policy.page + 1) : undefined,
          jsonLd: createTopicSchemas({
            config,
            origin,
            topic,
            total: result.total,
            posts,
          }),
        };
      } else if (policy.kind === 'static') {
        const page = STATIC_METADATA[policy.route];
        bodyHtml = renderStaticPage(policy.route);
        metadataInput = {
          ...page,
          canonicalPath: policy.canonicalPath,
          indexing: policy.indexing,
          type: 'website',
          jsonLd: createSiteSchemas({ config, origin }),
        };
      } else if (policy.kind === 'private') {
        bodyHtml = renderPrivateShell();
        metadataInput = {
          title: 'Account',
          description: 'Private Horizon account page.',
          indexing: 'noindex-nofollow',
          type: 'website',
        };
      } else {
        status = 404;
        bodyHtml = renderErrorPage(404);
        metadataInput = {
          title: 'Page Not Found',
          description: 'The requested Horizon page does not exist or is no longer public.',
          indexing: 'noindex-nofollow',
          type: 'website',
        };
      }
    } catch (error) {
      status = error instanceof BackendError && error.status === 404 ? 404 : 503;
      if (status === 503) logger.error('Failed to render SEO page:', error);
      bodyHtml = renderErrorPage(status);
      metadataInput = {
        title: status === 404 ? 'Page Not Found' : 'Temporarily Unavailable',
        description:
          status === 404
            ? 'The requested Horizon page does not exist or is no longer public.'
            : 'Horizon could not load this public page right now.',
        indexing: 'noindex-nofollow',
        type: 'website',
      };
    }

    const metadata = createPageMetadata({
      config,
      origin,
      imageUrl: `${origin}${config.defaultImagePath}`,
      ...metadataInput,
    });
    const crawler = isCrawlerRequest(request);
    const renderBodyFallback = status >= 400 || crawler;
    const entryMode = status >= 400 || crawler ? 'omit' : 'immediate';
    const html = injectDocument(indexHtml, {
      headHtml: renderHead(metadata),
      bodyHtml: renderBodyFallback ? bodyHtml : '',
      entryMode,
    });
    const cacheControl =
      status === 503
        ? 'no-store'
        : policy.kind === 'private'
          ? 'no-store'
          : status === 404
            ? 'public, max-age=60'
            : policy.kind === 'article' || policy.kind === 'author'
              ? 'public, max-age=300, stale-while-revalidate=3600'
              : 'public, max-age=60, stale-while-revalidate=300';

    writeResponse(
      request,
      response,
      status,
      {
        ...securityHeaders(config),
        'content-type': 'text/html; charset=utf-8',
        'cache-control': cacheControl,
        vary: 'User-Agent',
        ...(status === 503 ? { 'retry-after': '60' } : {}),
      },
      html,
    );
  };

  // Precompressed at build time, never on the fly: the origin uploads the
  // encoded bytes, which is the only part of the transfer it pays for.
  const negotiateEncoding = async (request, assetPath) => {
    const accepted = parseAcceptedEncodings(request.headers['accept-encoding']);

    if (accepted.has('br') && (await isFile(`${assetPath}.br`))) {
      return { encoding: 'br', filePath: `${assetPath}.br` };
    }
    if (accepted.has('gzip') && (await isFile(`${assetPath}.gz`))) {
      return { encoding: 'gzip', filePath: `${assetPath}.gz` };
    }
    return { encoding: undefined, filePath: assetPath };
  };

  const serveAsset = async (request, response, assetPath, pathname) => {
    const extension = extname(assetPath).toLowerCase();
    const compressible = COMPRESSIBLE_EXTENSIONS.has(extension);
    const { encoding, filePath } = compressible
      ? await negotiateEncoding(request, assetPath)
      : { encoding: undefined, filePath: assetPath };
    const fileStat = await stat(filePath);
    const headers = {
      ...securityHeaders(config),
      'content-type': MIME_TYPES.get(extension) || 'application/octet-stream',
      'content-length': String(fileStat.size),
      'cache-control': /^\/assets\/.+-[a-zA-Z0-9_-]{6,}\./.test(pathname)
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600',
      // Emitted even when the raw copy wins, so Cloudflare keys its cache on the
      // encoding instead of serving one client's variant to everyone.
      ...(compressible ? { vary: 'accept-encoding' } : {}),
      ...(encoding ? { 'content-encoding': encoding } : {}),
    };
    response.writeHead(200, headers);
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(filePath).pipe(response);
  };

  const servePostImage = async (request, response, policy) => {
    try {
      const sourceUrl = await backend.resolvePostImageSource(policy.id);
      if (!sourceUrl) {
        redirectResponse(request, response, config.defaultImagePath, config);
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), config.requestTimeoutMs);
      let source;
      try {
        let currentUrl = sourceUrl;
        for (let redirectCount = 0; redirectCount <= MAX_IMAGE_REDIRECTS; redirectCount += 1) {
          source = await fetchImpl(currentUrl, {
            redirect: 'manual',
            headers: { accept: 'image/avif,image/webp,image/png,image/jpeg,image/*' },
            signal: controller.signal,
          });
          if (source.status < 300 || source.status >= 400) break;

          const nextUrl = getAllowedImageRedirect(
            source.headers.get('location'),
            currentUrl,
            config,
          );
          if (!nextUrl || redirectCount === MAX_IMAGE_REDIRECTS) {
            redirectResponse(request, response, config.defaultImagePath, config);
            return;
          }
          currentUrl = nextUrl;
        }
      } finally {
        clearTimeout(timeout);
      }
      if (!source.ok) {
        if (source.status === 404) {
          redirectResponse(request, response, config.defaultImagePath, config);
          return;
        }
        throw new BackendError(`Image source returned ${source.status}`);
      }

      const contentType = normalizeContentType(source.headers.get('content-type'));
      const declaredLength = Number(source.headers.get('content-length') || 0);
      if (!ALLOWED_PROXY_IMAGE_TYPES.has(contentType) || declaredLength > config.maxImageBytes) {
        redirectResponse(request, response, config.defaultImagePath, config);
        return;
      }

      const body = await readBoundedBody(source, config.maxImageBytes);
      if (!body) {
        redirectResponse(request, response, config.defaultImagePath, config);
        return;
      }

      writeResponse(
        request,
        response,
        200,
        {
          ...securityHeaders(config),
          'content-type': contentType,
          ...(contentType === 'image/svg+xml'
            ? {
              'content-security-policy': 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox',
            }
            : {}),
          'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
        },
        body,
      );
    } catch (error) {
      const status = error instanceof BackendError && error.status === 404 ? 404 : 503;
      if (status === 503) logger.error('Failed to serve SEO post image:', error);
      writeResponse(
        request,
        response,
        status,
        {
          ...securityHeaders(config),
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
          ...(status === 503 ? { 'retry-after': '60' } : {}),
        },
        status === 404 ? 'Post image not found' : 'Post image temporarily unavailable',
      );
    }
  };

  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      writeResponse(
        request,
        response,
        405,
        {
          ...securityHeaders(config),
          allow: 'GET, HEAD',
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
        },
        'Method Not Allowed',
      );
      return;
    }

    try {
      const url = new URL(request.url || '/', 'http://localhost');
      const origin = getRequestOrigin(request, config);
      if (url.pathname === '/index.html') {
        redirectResponse(request, response, '/', config, 301);
        return;
      }
      const assetPath = getSafeAssetPath(distDir, url.pathname);
      const encodedSibling = assetPath && ENCODED_EXTENSIONS.has(extname(assetPath).toLowerCase());
      if (assetPath && !encodedSibling && (await isFile(assetPath))) {
        await serveAsset(request, response, assetPath, url.pathname);
        return;
      }

      const policy = classifyRoute(url);
      if (
        policy.kind === 'legacy-article' ||
        policy.kind === 'tag-redirect' ||
        policy.kind === 'topic-redirect'
      ) {
        redirectResponse(request, response, policy.canonicalPath, config, 301);
        return;
      }

      if (policy.kind === 'robots') {
        writeResponse(
          request,
          response,
          200,
          {
            ...securityHeaders(config),
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'public, max-age=300',
          },
          renderRobots(origin),
        );
        return;
      }

      if (policy.kind === 'sitemap' || policy.kind === 'feed') {
        try {
          const isSitemap = policy.kind === 'sitemap';
          // The sitemap makes one `/topics` request (cached). Topics are an extra: when
          // the list cannot be loaded the sitemap goes out without them, for a short
          // time, rather than failing the posts and series with it.
          let topicsUnavailable = false;
          const loadTopics = () =>
            backend.listPublicTopics().catch((error) => {
              topicsUnavailable = true;
              logger.error('Failed to load topics for the sitemap:', error);
              return [];
            });
          const [posts, series, topics] = await Promise.all([
            backend.listAllPublishedPosts({ language: policy.language }),
            isSitemap ? backend.listAllPublicSeries() : Promise.resolve([]),
            isSitemap ? loadTopics() : Promise.resolve([]),
          ]);
          writeResponse(
            request,
            response,
            200,
            {
              ...securityHeaders(config),
              'content-type': isSitemap
                ? 'application/xml; charset=utf-8'
                : 'application/rss+xml; charset=utf-8',
              'cache-control': topicsUnavailable
                ? 'public, max-age=60'
                : 'public, max-age=300, stale-while-revalidate=3600',
            },
            isSitemap
              ? renderSitemap({ origin, posts, series, topics })
              : renderRss({ origin, posts, config, language: policy.language }),
          );
        } catch (error) {
          logger.error(`Failed to render ${policy.kind}:`, error);
          writeResponse(
            request,
            response,
            503,
            {
              ...securityHeaders(config),
              'content-type': 'text/plain; charset=utf-8',
              'cache-control': 'no-store',
              'retry-after': '60',
            },
            'Temporarily unavailable',
          );
        }
        return;
      }

      if (policy.kind === 'image') {
        await servePostImage(request, response, policy);
        return;
      }

      if (policy.kind === 'asset') {
        writeResponse(
          request,
          response,
          404,
          {
            ...securityHeaders(config),
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'public, max-age=60',
          },
          'Asset not found',
        );
        return;
      }

      await renderHtml(request, response, policy, origin);
    } catch (error) {
      logger.error('Failed to serve request:', error);
      writeResponse(
        request,
        response,
        500,
        {
          ...securityHeaders(config),
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
        },
        'Internal Server Error',
      );
    }
  });
};

// The topic lookups choose their lane from the cached visible list, so the list is
// loaded at start and refreshed in the background rather than by a visitor's request.
// `intervalMs` is the list's cache lifetime; the refresh runs at 0.9 of it (the
// lifetime kept within 30 s and the largest timer delay), forced, so the list is never
// much older than one lifetime. A lifetime that is not a positive number starts nothing.
const WARM_MIN_TTL_MS = 30 * 1000;
const WARM_MAX_TTL_MS = 2 ** 31 - 1;

export const keepTopicListWarm = (backend, { intervalMs, logger = console }) => {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    logger.warn('Not keeping the topic list warm: the cache lifetime is not a positive number');
    return () => {};
  }
  const ttlMs = Math.min(Math.max(intervalMs, WARM_MIN_TTL_MS), WARM_MAX_TTL_MS);

  const load = () => {
    backend.listPublicTopics({ force: true }).catch((error) => {
      logger.warn(`Topic list refresh failed: ${error?.status ?? error?.name ?? 'error'}`);
    });
  };
  load();
  const timer = setInterval(load, Math.floor(ttlMs * 0.9));
  timer.unref?.();
  return () => clearInterval(timer);
};

export const startSeoServer = ({
  config = createSeoConfig(process.env),
  distDir = resolve(defaultRootDir, 'dist'),
  backend = createBackendClient(config),
  fetchImpl = globalThis.fetch,
  logger = console,
  port = Number(process.env.PORT || 3000),
} = {}) => {
  const server = createSeoServer({ config, distDir, backend, fetchImpl, logger });
  const stopWarming = keepTopicListWarm(backend, { intervalMs: config.cacheTtlMs, logger });
  server.on('close', stopWarming);
  server.listen(port, '0.0.0.0', () => {
    logger.info(`Serving Horizon Blog with SEO rendering on port ${port}`);
  });
  return server;
};

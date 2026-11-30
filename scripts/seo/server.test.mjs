import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendError } from './backend.mjs';
import { createSeoConfig } from './config.mjs';
import { createSeoServer } from './server.mjs';
import { toPublicPostPath } from './urls.mjs';

const articlePath = toPublicPostPath(76);

const post = {
  id: 76,
  title: 'API Performance',
  contentMarkdown: '# Evidence\n\nMeasure first, then optimize.',
  createdAt: '2026-05-31T15:35:12.405931Z',
  updatedAt: '2026-05-31T15:57:35.464126Z',
  status: 'published',
  author: { id: 1, name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
  tags: ['api'],
};

const topicDetail = {
  id: 3,
  slug: 'engineering',
  name: 'Engineering',
  description: 'How software gets built.',
  hidden: false,
  postCount: 3,
  topAuthors: [{ id: 1, name: 'Connor Tran', postCount: 3 }],
};

const series = {
  id: 9,
  slug: 'database-engineering',
  title: 'Database Engineering',
  description: 'Connected blogs about practical database design.',
  author: { id: 1, name: 'Connor Tran' },
  partCount: 1,
  updatedAt: '2026-06-12T10:00:00.000Z',
  parts: [
    {
      postId: 76,
      title: 'API Performance',
      description: 'Measure first, then optimize.',
      readingTime: 6,
      tags: ['api'],
      position: 1,
    },
  ],
};

const indexHtml = `<!doctype html>
<html lang="en"><head>
<!--app-meta:start--><meta name="description" content="old"><!--app-meta:end-->
<title>Horizon</title>
</head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`;

const browserHeaders = {
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
};

const crawlerHeaders = {
  'user-agent':
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
};

// `fetch` transparently decodes `content-encoding`, which is exactly what these
// assertions need to see, so the precompression tests go through `node:http`
// and compare the bytes actually put on the wire.
const rawRequest = (url, { method = 'GET', headers = {} } = {}) =>
  new Promise((settle, fail) => {
    const clientRequest = httpRequest(url, { method, headers }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () =>
        settle({
          status: response.statusCode,
          headers: response.headers,
          body: Buffer.concat(chunks),
        }),
      );
      response.on('error', fail);
    });
    clientRequest.on('error', fail);
    clientRequest.end();
  });

const createBackend = () => ({
  getPublishedPost: vi.fn().mockResolvedValue(post),
  listPublishedPosts: vi.fn().mockResolvedValue({
    posts: [post],
    page: 1,
    limit: 9,
    total: 1,
  }),
  listPublishedPostSummaries: vi.fn().mockResolvedValue({
    posts: [{ ...post, description: 'Measure first, then optimize.' }],
    page: 1,
    limit: 9,
    total: 1,
  }),
  listAllPublishedPosts: vi.fn().mockResolvedValue([post]),
  listPublicSeries: vi.fn().mockResolvedValue({
    items: [series],
    page: 1,
    limit: 9,
    total: 1,
    totalPages: 1,
  }),
  listAllPublicSeries: vi.fn().mockResolvedValue([series]),
  getPublicSeries: vi.fn().mockResolvedValue(series),
  resolveAuthor: vi.fn().mockResolvedValue({
    id: '1',
    name: 'Connor Tran',
    slug: 'connor-tran',
    path: '/authors/connor-tran-aa1K2Lroie',
    bio: 'Backend engineer and writer.',
    posts: [post],
    page: 1,
    limit: 6,
    total: 1,
  }),
  // Like the real backend for a known tag: every post carries the tag asked for.
  listTagPostSummaries: vi.fn().mockImplementation(async (tag) => ({
    posts: [{ ...post, description: 'Measure first, then optimize.', tags: [tag] }],
    page: 1,
    limit: 9,
    total: 3,
  })),
  getPublicTopic: vi.fn().mockImplementation(async (slug) => ({ ...topicDetail, slug })),
  // Like the real backend for a known topic: every post carries the topic asked for.
  listTopicPostSummaries: vi.fn().mockImplementation(async (slug) => ({
    posts: [
      {
        ...post,
        description: 'Measure first, then optimize.',
        topic: { slug, name: 'Engineering' },
      },
    ],
    page: 1,
    limit: 9,
    total: 3,
  })),
  listPublicTopics: vi.fn().mockResolvedValue([
    { slug: 'engineering', name: 'Engineering', postCount: 1 },
    { slug: 'empty', name: 'Empty', postCount: 0 },
  ]),
  resolvePostImageSource: vi
    .fn()
    .mockResolvedValue('https://minio.connortran.io.vn/cover.png?X-Amz-Signature=secret'),
});

describe('SEO HTTP gateway', () => {
  let distDir;
  let server;
  let baseUrl;
  let backend;
  let imageFetch;

  beforeEach(async () => {
    distDir = await mkdtemp(join(tmpdir(), 'horizon-seo-'));
    await mkdir(join(distDir, 'assets'));
    await writeFile(join(distDir, 'index.html'), indexHtml);
    await writeFile(join(distDir, 'assets', 'app-ABC123.js'), 'console.log("app")');
    backend = createBackend();
    imageFetch = vi.fn().mockResolvedValue(
      new Response(Uint8Array.from([137, 80, 78, 71]), {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': '4' },
      }),
    );
    const config = createSeoConfig({
      PUBLIC_SITE_URL: 'http://127.0.0.1',
      SEO_MAX_IMAGE_BYTES: '64',
    });
    server = createSeoServer({
      config,
      distDir,
      backend,
      fetchImpl: imageFetch,
      logger: { error: vi.fn(), info: vi.fn() },
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
    config.siteUrl = baseUrl;
  });

  afterEach(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  it('serves app shell public pages to browsers without visible SEO fallback content', async () => {
    const home = await fetch(`${baseUrl}/`, { headers: browserHeaders });
    const homeHtml = await home.text();
    expect(home.status).toBe(200);
    expect(homeHtml).toContain('<div id="root"></div>');
    expect(homeHtml).not.toContain('data-seo-fallback="true"');
    expect(homeHtml).not.toContain('<h1>Thoughtful writing for curious readers</h1>');
    expect(homeHtml).toContain(`rel="canonical" href="${baseUrl}/"`);
    expect(homeHtml).toContain('<script type="module" src="/assets/app.js"></script>');
    expect(homeHtml).not.toContain('data-horizon-entry-loader="deferred"');
    expect(backend.listPublishedPostSummaries).toHaveBeenCalledWith({ page: 1, limit: 9 });
    expect(backend.listPublishedPosts).not.toHaveBeenCalled();

    const article = await fetch(`${baseUrl}${articlePath}`, { headers: browserHeaders });
    const articleHtml = await article.text();
    expect(article.status).toBe(200);
    expect(articleHtml).toContain('<div id="root"></div>');
    expect(articleHtml).not.toContain('data-seo-fallback="true"');
    expect(articleHtml).not.toContain('<h1>API Performance</h1>');
    expect(articleHtml).toContain(`content="${baseUrl}/seo/post-image/76"`);
    expect(articleHtml).toContain('"@type":"BlogPosting"');
  });

  it('points the article canonical at the original and keeps og:url and JSON-LD on Horizon', async () => {
    backend.getPublishedPost.mockResolvedValueOnce({
      ...post,
      originalUrl: 'https://dev.to/me/original-post',
    });

    const response = await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders });
    const html = await response.text();
    const articleSchema = html.match(/<script[^>]*ld\+json[^>]*>([^<]*"BlogPosting"[^<]*)<\/script>/)[1];

    expect(response.status).toBe(200);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('rel="canonical" href="https://dev.to/me/original-post"');
    expect(html).toContain(`property="og:url" content="${baseUrl}${articlePath}"`);
    expect(articleSchema).toContain(`"url":"${baseUrl}${articlePath}"`);
    expect(articleSchema).not.toContain('dev.to');
    expect(html).toContain('First published at <a href="https://dev.to/me/original-post"');
  });

  it('keeps the Horizon canonical when the original address is on the site itself', async () => {
    for (const originalUrl of [
      `${baseUrl}/blog/legacy-slug`,
      `${baseUrl.replace('http://', 'HTTP://')}/Blog/legacy-slug`,
    ]) {
      backend.getPublishedPost.mockResolvedValueOnce({ ...post, originalUrl });

      const html = await (await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders })).text();

      expect(html, originalUrl).toContain(`rel="canonical" href="${baseUrl}${articlePath}"`);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    }
  });

  it('keeps the Horizon canonical for an article without an original address', async () => {
    const response = await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(html).toContain(`rel="canonical" href="${baseUrl}${articlePath}"`);
    expect(html).not.toContain('First published at');
  });

  it('serves a Vietnamese article with vi_VN and inLanguage vi', async () => {
    backend.getPublishedPost.mockResolvedValueOnce({ ...post, language: 'vi' });

    const response = await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('property="og:locale" content="vi_VN"');
    expect(html).not.toContain('content="en_US"');
    expect(html).toContain('"inLanguage":"vi"');
    expect(html).toContain('<article lang="vi"');
    expect(html).toContain('<html lang="en">');
  });

  it('serves an English article with en_US and inLanguage en', async () => {
    backend.getPublishedPost.mockResolvedValueOnce({ ...post, language: 'en' });

    const html = await (await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders })).text();

    expect(html).toContain('property="og:locale" content="en_US"');
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain('"inLanguage":"en"');
    expect(html).toContain('<article lang="en"');
  });

  it('serves an article with no language without claiming one', async () => {
    backend.getPublishedPost.mockResolvedValueOnce({ ...post, language: null });

    const response = await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders });
    const html = await response.text();
    const articleSchema = html.match(/<script[^>]*ld\+json[^>]*>([^<]*"BlogPosting"[^<]*)<\/script>/)[1];

    expect(response.status).toBe(200);
    expect(html).toContain('property="og:locale" content="en_US"');
    expect(articleSchema).not.toContain('inLanguage');
    expect(html).not.toContain('<article lang');
    expect(html).not.toMatch(/lang="(null|unknown|undefined)"/);
    expect(html).not.toMatch(/>(null|unknown)</);
  });

  it('allows Cloudflare Web Analytics automatic beacon injection in the CSP', async () => {
    const response = await fetch(`${baseUrl}/`, { headers: browserHeaders });
    const csp = response.headers.get('content-security-policy');

    expect(csp).toContain(
      'script-src \'self\' \'unsafe-inline\' https://static.cloudflareinsights.com',
    );
    expect(csp).toContain('connect-src \'self\'');
  });

  it('allows only the YouTube privacy-enhanced origin in frame-src', async () => {
    const response = await fetch(`${baseUrl}/`, { headers: browserHeaders });
    const csp = response.headers.get('content-security-policy');

    expect(csp).toContain('frame-src https://www.youtube-nocookie.com');
    expect(csp.match(/frame-src ([^;]*)/)?.[1]).toBe('https://www.youtube-nocookie.com');
    expect(csp).toContain('frame-ancestors \'none\'');
    expect(csp).toContain('default-src \'self\'');
  });

  it('serves crawler-readable public pages with route-specific metadata', async () => {
    const home = await fetch(`${baseUrl}/`, { headers: crawlerHeaders });
    const homeHtml = await home.text();
    expect(home.status).toBe(200);
    expect(homeHtml).toContain('<h1>Thoughtful writing for curious readers</h1>');
    expect(homeHtml).toContain(`rel="canonical" href="${baseUrl}/"`);
    expect(homeHtml).not.toContain('<script type="module" src="/assets/app.js"></script>');

    const article = await fetch(`${baseUrl}${articlePath}`, { headers: crawlerHeaders });
    const articleHtml = await article.text();
    expect(article.status).toBe(200);
    expect(articleHtml).toContain('<h1>API Performance</h1>');
    expect(articleHtml).toContain('<h1 id="evidence">Evidence</h1>');
    expect(articleHtml).toContain(`content="${baseUrl}/seo/post-image/76"`);
    expect(articleHtml).not.toContain('X-Amz-');
    expect(articleHtml).toContain('"@type":"BlogPosting"');

    const author = await fetch(`${baseUrl}/authors/connor-tran-aa1K2Lroie`, {
      headers: crawlerHeaders,
    });
    expect(await author.text()).toContain('Backend engineer and writer.');
  });

  it('serves the coded author page with its canonical link', async () => {
    const response = await fetch(`${baseUrl}/authors/connor-tran-aa1K2Lroie?page=2`, {
      headers: crawlerHeaders,
    });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain(
      `rel="canonical" href="${baseUrl}/authors/connor-tran-aa1K2Lroie?page=2"`,
    );
    expect(html).toContain('"@type":"ProfilePage"');
    expect(html).toContain(`"url":"${baseUrl}/authors/connor-tran-aa1K2Lroie"`);
    expect(backend.resolveAuthor).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'author', form: 'code', id: '1' }),
      { page: 2, limit: 6 },
    );
  });

  it('author page shows the API excerpt', async () => {
    backend.resolveAuthor.mockResolvedValueOnce({
      id: '1',
      name: 'Connor Tran',
      slug: 'connor-tran',
      path: '/authors/connor-tran-aa1K2Lroie',
      posts: [{ ...post, description: 'An excerpt written by the API.' }],
      page: 1,
      limit: 6,
      total: 1,
    });

    const response = await fetch(`${baseUrl}/authors/connor-tran-aa1K2Lroie`, {
      headers: crawlerHeaders,
    });

    expect(await response.text()).toContain('An excerpt written by the API.');
  });

  it('301s a wrong name part and keeps the query string', async () => {
    const response = await fetch(`${baseUrl}/authors/old-name-aa1K2Lroie?page=2&utm_source=x`, {
      redirect: 'manual',
      headers: crawlerHeaders,
    });

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(
      '/authors/connor-tran-aa1K2Lroie?page=2&utm_source=x',
    );
  });

  it('301s legacy slug and numeric author URLs', async () => {
    for (const legacy of ['connor-tran', '1']) {
      const response = await fetch(`${baseUrl}/authors/${legacy}`, {
        redirect: 'manual',
        headers: crawlerHeaders,
      });

      expect(response.status).toBe(301);
      expect(response.headers.get('location')).toBe('/authors/connor-tran-aa1K2Lroie');
    }
  });

  it('does not redirect the canonical author URL again', async () => {
    const response = await fetch(`${baseUrl}/authors/connor-tran-aa1K2Lroie`, {
      redirect: 'manual',
      headers: crawlerHeaders,
    });

    expect(response.status).toBe(200);
  });

  it('404s an unknown author code', async () => {
    backend.resolveAuthor.mockRejectedValueOnce(
      new BackendError('Author not found', { status: 404, transient: false }),
    );

    const response = await fetch(`${baseUrl}/authors/nobody-aa1K2Lroie`, {
      headers: crawlerHeaders,
    });

    expect(response.status).toBe(404);
  });

  it('serves a tag page with canonical and JSON-LD', async () => {
    backend.listTagPostSummaries.mockResolvedValueOnce({
      posts: [{ ...post, description: 'Measure first, then optimize.', tags: ['c++'] }],
      page: 2,
      limit: 9,
      total: 25,
    });

    const response = await fetch(`${baseUrl}/tags/c%2B%2B?page=2`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(backend.listTagPostSummaries).toHaveBeenCalledWith('c++', { page: 2, limit: 9 });
    expect(html).toContain(`rel="canonical" href="${baseUrl}/tags/c%2B%2B?page=2"`);
    expect(html).toContain(`rel="prev" href="${baseUrl}/tags/c%2B%2B"`);
    expect(html).toContain(`rel="next" href="${baseUrl}/tags/c%2B%2B?page=3"`);
    expect(html).toContain('content="index,follow,max-image-preview:large"');
    expect(html).toContain('<title data-horizon-seo="true">#c++ - Tag - Page 2 | Horizon</title>');
    expect(html).toContain('25 blogs tagged c++ on Horizon.');
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('<h1>#c++</h1>');
    expect(html).toContain(`href="${articlePath}"`);
  });

  it('serves a tag that needs encoding under its decoded name', async () => {
    for (const [pathname, tag] of [
      ['/tags/khoa-h%E1%BB%8Dc', 'khoa-học'],
      ['/tags/a%2Fb', 'a/b'],
      ['/tags/c%23', 'c#'],
      ['/tags/100%25', '100%'],
    ]) {
      backend.listTagPostSummaries.mockClear();
      const response = await fetch(`${baseUrl}${pathname}`, { headers: crawlerHeaders });

      expect(response.status).toBe(200);
      expect(backend.listTagPostSummaries).toHaveBeenCalledWith(tag, { page: 1, limit: 9 });
      expect(await response.text()).toContain(`rel="canonical" href="${baseUrl}${pathname}"`);
    }
  });

  it('404s an unknown tag', async () => {
    backend.listTagPostSummaries.mockResolvedValueOnce({ posts: [], page: 1, limit: 9, total: 0 });

    const response = await fetch(`${baseUrl}/tags/no-such-tag`, { headers: crawlerHeaders });

    expect(response.status).toBe(404);
    expect(await response.text()).toContain('Page Not Found');
  });

  it('404s a tag the backend ignored, which returns the whole archive', async () => {
    // Posts that do not carry the tag asked for, on the first and a later page.
    for (const [page, total] of [
      [1, 40],
      [2, 40],
    ]) {
      backend.listTagPostSummaries.mockResolvedValueOnce({
        posts: [{ ...post, description: 'x', tags: ['api'] }],
        page,
        limit: 9,
        total,
      });

      const response = await fetch(`${baseUrl}/tags/made-up-tag?page=${page}`, {
        headers: crawlerHeaders,
      });

      expect(response.status).toBe(404);
      expect(await response.text()).toContain('Page Not Found');
    }
  });

  it('404s a tag when only some of the returned posts carry it', async () => {
    backend.listTagPostSummaries.mockResolvedValueOnce({
      posts: [
        { ...post, description: 'x', tags: ['react'] },
        { ...post, id: 77, description: 'y', tags: ['api'] },
      ],
      page: 1,
      limit: 9,
      total: 12,
    });

    const response = await fetch(`${baseUrl}/tags/react`, { headers: crawlerHeaders });

    expect(response.status).toBe(404);
  });

  it('redirects a tag spelled differently from its key to the key without asking the backend', async () => {
    for (const [from, to] of [
      ['/tags/React', '/tags/react'],
      ['/tags/a%20b', '/tags/a-b'],
      ['/tags/React?page=2', '/tags/react?page=2'],
      ['/tags/%20react%20?page=3', '/tags/react?page=3'],
    ]) {
      const response = await fetch(`${baseUrl}${from}`, {
        headers: crawlerHeaders,
        redirect: 'manual',
      });

      expect(response.status, from).toBe(301);
      expect(response.headers.get('location'), from).toBe(to);
    }
    expect(backend.listTagPostSummaries).not.toHaveBeenCalled();
  });

  it('never redirects a tag off the site', async () => {
    for (const from of ['/tags/%2F%2FEvil.com', '/tags/%5C%5CEvil.com']) {
      const response = await fetch(`${baseUrl}${from}`, {
        headers: crawlerHeaders,
        redirect: 'manual',
      });
      const location = response.headers.get('location');

      expect(response.status).toBe(301);
      expect(location).toMatch(/^\/tags\/[A-Za-z0-9%.]+$/);
      expect(new URL(location, baseUrl).origin).toBe(baseUrl);
    }
  });

  it('serves the key in the title, heading and structured data', async () => {
    const response = await fetch(`${baseUrl}/tags/react`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(backend.listTagPostSummaries).toHaveBeenCalledWith('react', { page: 1, limit: 9 });
    expect(html).toContain('<title data-horizon-seo="true">#react - Tag | Horizon</title>');
    expect(html).toContain('<h1>#react</h1>');
    expect(html).toContain('"name":"#react"');
  });

  it('404s a tag with a comma, no key or more than 50 characters without asking the backend', async () => {
    for (const pathname of [
      '/tags/react%2Cgo',
      '/tags/%E2%80%8B',
      `/tags/${'a'.repeat(51)}`,
    ]) {
      const response = await fetch(`${baseUrl}${pathname}`, { headers: crawlerHeaders });

      expect(response.status, pathname).toBe(404);
    }
    expect(backend.listTagPostSummaries).not.toHaveBeenCalled();
  });

  it('does not turn a zero page size into a next link', async () => {
    backend.listTagPostSummaries.mockResolvedValueOnce({
      posts: [{ ...post, description: 'x', tags: ['react'] }],
      page: 1,
      limit: 0,
      total: 5,
    });

    const response = await fetch(`${baseUrl}/tags/react`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).not.toContain('rel="next"');
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  it('404s a malformed percent sequence in a tag URL without asking the backend', async () => {
    for (const pathname of ['/tags/100%', '/tags/%E0%A4%A', '/tags/%ZZ']) {
      const response = await fetch(`${baseUrl}${pathname}`, { headers: crawlerHeaders });

      expect(response.status).toBe(404);
    }
    expect(backend.listTagPostSummaries).not.toHaveBeenCalled();
  });

  it('noindexes a tag with fewer than 3 posts', async () => {
    backend.listTagPostSummaries.mockResolvedValueOnce({
      posts: [{ ...post, description: 'x', tags: ['rare'] }],
      page: 1,
      limit: 9,
      total: 2,
    });

    const response = await fetch(`${baseUrl}/tags/rare`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('content="noindex,follow,noarchive"');
    expect(html).toContain(`rel="canonical" href="${baseUrl}/tags/rare"`);
  });

  it('indexes a tag with exactly 3 posts', async () => {
    const response = await fetch(`${baseUrl}/tags/threshold`, { headers: crawlerHeaders });

    expect(await response.text()).toContain('content="index,follow,max-image-preview:large"');
  });

  it('404s a tag page past the end', async () => {
    backend.listTagPostSummaries.mockResolvedValueOnce({
      posts: [],
      page: 2,
      limit: 9,
      total: 5,
    });

    const response = await fetch(`${baseUrl}/tags/react?page=2`, { headers: crawlerHeaders });

    expect(response.status).toBe(404);
  });

  it('keeps a duplicate-query tag page out of the index with a clean canonical', async () => {
    const response = await fetch(`${baseUrl}/tags/react?utm_source=x`, {
      headers: crawlerHeaders,
    });
    const html = await response.text();

    expect(html).toContain('content="noindex,follow,noarchive"');
    expect(html).toContain(`rel="canonical" href="${baseUrl}/tags/react"`);
  });

  it('serves /write with its own title, description and canonical', async () => {
    const response = await fetch(`${baseUrl}/write`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('<title data-horizon-seo="true">Write on Horizon');
    expect(html).toContain('Write long-form blogs and series on Horizon');
    expect(html).toContain(`rel="canonical" href="${baseUrl}/write"`);
    expect(html).toContain('<h1>Write on Horizon</h1>');
  });

  describe('topic pages', () => {
    const topicPost = (slug = 'engineering') => ({
      ...post,
      description: 'Measure first, then optimize.',
      topic: { slug, name: 'Engineering' },
    });
    const get = (path, options = {}) =>
      fetch(`${baseUrl}${path}`, { headers: crawlerHeaders, ...options });

    it('serves a topic page with canonical and JSON-LD', async () => {
      backend.listTopicPostSummaries.mockResolvedValueOnce({
        posts: [topicPost()],
        page: 2,
        limit: 9,
        total: 25,
      });

      const response = await get('/topics/engineering?page=2');
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(backend.getPublicTopic).toHaveBeenCalledWith('engineering');
      expect(backend.listTopicPostSummaries).toHaveBeenCalledWith('engineering', {
        page: 2,
        limit: 9,
      });
      expect(html).toContain(`rel="canonical" href="${baseUrl}/topics/engineering?page=2"`);
      expect(html).toContain(`rel="prev" href="${baseUrl}/topics/engineering"`);
      expect(html).toContain(`rel="next" href="${baseUrl}/topics/engineering?page=3"`);
      expect(html).toContain('content="index,follow,max-image-preview:large"');
      expect(html).toContain(
        '<title data-horizon-seo="true">Engineering - Topic - Page 2 | Horizon</title>',
      );
      expect(html).toContain('content="How software gets built."');
      expect(html).toContain('"@type":"CollectionPage"');
      expect(html).toContain('"@type":"BreadcrumbList"');
      expect(html).toContain('<h1>Engineering</h1>');
      expect(html).toContain(`href="${articlePath}"`);
    });

    it('makes one topic call and one list call for a page', async () => {
      await get('/topics/engineering');

      expect(backend.getPublicTopic).toHaveBeenCalledTimes(1);
      expect(backend.listTopicPostSummaries).toHaveBeenCalledTimes(1);
      expect(backend.listPublicTopics).not.toHaveBeenCalled();
    });

    it('cuts a long description at a word boundary within 160 characters', async () => {
      backend.getPublicTopic.mockResolvedValueOnce({
        ...topicDetail,
        description: `${'word '.repeat(60)}end`,
      });

      const html = await (await get('/topics/engineering')).text();
      const content = html.match(/ name="description" content="([^"]*)"/)?.[1] ?? '';

      expect(content.length).toBeLessThanOrEqual(160);
      expect(content.endsWith('word...')).toBe(true);
    });

    it('escapes the topic name and description in the head and the body', async () => {
      backend.getPublicTopic.mockResolvedValueOnce({
        ...topicDetail,
        name: '<script>alert("x")</script> "q"',
        description: '<script>alert(1)</script> it\'s "quoted"',
      });

      const html = await (await get('/topics/engineering')).text();

      expect(html).not.toContain('<script>alert');
      expect(html).not.toContain('</script> "q"');
      expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &quot;q&quot;');
      const jsonLd = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)];
      expect(jsonLd.length).toBeGreaterThan(0);
      for (const [, body] of jsonLd) expect(() => JSON.parse(body)).not.toThrow();
    });

    it('404s an unknown topic and does not render a list', async () => {
      backend.getPublicTopic.mockRejectedValueOnce(
        new BackendError('Topic not found', { status: 404, transient: false }),
      );

      const response = await get('/topics/no-such-topic');

      expect(response.status).toBe(404);
      expect(await response.text()).toContain('Page Not Found');
    });

    it('404s an unknown topic even when the list answered with the whole archive', async () => {
      backend.getPublicTopic.mockRejectedValueOnce(
        new BackendError('Topic not found', { status: 404, transient: false }),
      );
      backend.listTopicPostSummaries.mockResolvedValueOnce({
        posts: [post],
        page: 1,
        limit: 9,
        total: 40,
      });

      const response = await get('/topics/no-such-topic');
      const html = await response.text();

      expect(response.status).toBe(404);
      expect(html).not.toContain('API Performance');
    });

    it('404s a topic the backend ignored, which returns the whole archive', async () => {
      for (const posts of [
        [{ ...post, description: 'x', topic: { slug: 'design', name: 'Design' } }],
        [{ ...post, description: 'x', topic: null }],
        [topicPost(), { ...post, id: 77, description: 'y', topic: { slug: 'design', name: 'Design' } }],
      ]) {
        backend.listTopicPostSummaries.mockResolvedValueOnce({ posts, page: 1, limit: 9, total: 40 });

        const response = await get('/topics/engineering');

        expect(response.status).toBe(404);
        expect(await response.text()).not.toContain('API Performance');
      }
    });

    it('404s a topic page past the end', async () => {
      backend.listTopicPostSummaries.mockResolvedValueOnce({
        posts: [topicPost()],
        page: 2,
        limit: 9,
        total: 9,
      });

      expect((await get('/topics/engineering?page=2')).status).toBe(404);
    });

    it('serves page 1 of an empty visible topic noindex, and 404s a later page', async () => {
      backend.getPublicTopic.mockResolvedValue({ ...topicDetail, postCount: 0 });
      backend.listTopicPostSummaries.mockResolvedValue({ posts: [], page: 1, limit: 9, total: 0 });

      const first = await get('/topics/engineering');
      const html = await first.text();

      expect(first.status).toBe(200);
      expect(html).toContain('content="noindex,follow');
      expect(html).toContain(`rel="canonical" href="${baseUrl}/topics/engineering"`);
      expect(html).toContain('No published articles are available yet.');
      expect((await get('/topics/engineering?page=2')).status).toBe(404);
    });

    it('noindexes a hidden topic', async () => {
      backend.getPublicTopic.mockResolvedValueOnce({ ...topicDetail, hidden: true });

      const response = await get('/topics/engineering');
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(html).toContain('content="noindex,follow');
      expect(html).toContain('<h1>Engineering</h1>');
    });

    it('keeps a duplicate-query topic page out of the index with a clean canonical', async () => {
      const html = await (await get('/topics/engineering?utm_source=x')).text();

      expect(html).toContain('content="noindex,follow');
      expect(html).toContain(`rel="canonical" href="${baseUrl}/topics/engineering"`);
    });

    it('redirects a non-canonical spelling without asking the backend', async () => {
      for (const [from, to] of [
        ['/topics/Engineering', '/topics/engineering'],
        ['/topics/ENGINEERING?page=2', '/topics/engineering?page=2'],
        ['/topics/engineering/', '/topics/engineering'],
        ['/topics/%65ngineering', '/topics/engineering'],
      ]) {
        const response = await get(from, { redirect: 'manual' });

        expect(response.status, from).toBe(301);
        expect(response.headers.get('location'), from).toBe(to);
      }
      expect(backend.getPublicTopic).not.toHaveBeenCalled();
      expect(backend.listTopicPostSummaries).not.toHaveBeenCalled();
    });

    it('never redirects, and never calls the backend for, anything that is not a slug', async () => {
      for (const from of [
        '/topics/%2F%2Fevil.com',
        '/topics/%5C%5Cevil.com',
        '/topics//evil.com',
        '/topics/a%0D%0Alocation:%20//evil.com',
        '/topics/a%00b',
        '/topics/100%',
        '/topics/a b',
        '/topics/',
        `/topics/${'a'.repeat(65)}`,
      ]) {
        const response = await get(from, { redirect: 'manual' });

        expect(response.status, from).toBe(404);
        expect(response.headers.get('location'), from).toBeNull();
      }
      expect(backend.getPublicTopic).not.toHaveBeenCalled();
      expect(backend.listTopicPostSummaries).not.toHaveBeenCalled();
    });

    it('answers 503, not 404, while the topic call is rate limited', async () => {
      backend.getPublicTopic.mockRejectedValueOnce(new BackendError('Backend returned 429'));

      const response = await get('/topics/engineering');

      expect(response.status).toBe(503);
    });

    it('lists the visible topics with posts in the sitemap from one /topics request', async () => {
      backend.listAllPublishedPosts.mockResolvedValueOnce([
        { ...post, topic: { slug: 'engineering', name: 'Engineering' } },
        { ...post, id: 77, topic: { slug: 'secret', name: 'Secret' } },
      ]);

      const body = await (await fetch(`${baseUrl}/sitemap.xml`)).text();

      expect(backend.listPublicTopics).toHaveBeenCalledTimes(1);
      expect(backend.getPublicTopic).not.toHaveBeenCalled();
      expect(body).toContain(`<loc>${baseUrl}/topics/engineering</loc>`);
      expect(body).not.toContain('/topics/secret');
      expect(body).not.toContain('/topics/empty');
    });

    it('does not ask for topics when serving the feed', async () => {
      await fetch(`${baseUrl}/feed.xml`);

      expect(backend.listPublicTopics).not.toHaveBeenCalled();
    });
  });

  it('serves valid robots, sitemap, and RSS instead of application HTML', async () => {
    const robots = await fetch(`${baseUrl}/robots.txt`);
    expect(robots.headers.get('content-type')).toContain('text/plain');
    expect(await robots.text()).toContain(`Sitemap: ${baseUrl}/sitemap.xml`);

    const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
    expect(sitemap.headers.get('content-type')).toContain('application/xml');
    const sitemapBody = await sitemap.text();
    expect(sitemapBody).toContain(`<loc>${baseUrl}${articlePath}</loc>`);
    expect(sitemapBody).toContain(`<loc>${baseUrl}/series</loc>`);
    expect(sitemapBody).toContain(`<loc>${baseUrl}/series/database-engineering</loc>`);
    expect(sitemapBody).not.toContain('<!doctype html>');

    const feed = await fetch(`${baseUrl}/feed.xml`);
    expect(feed.headers.get('content-type')).toContain('application/rss+xml');
    expect(await feed.text()).toContain(`<guid isPermaLink="true">${baseUrl}${articlePath}</guid>`);
  });

  it('serves a Vietnamese feed from the language-filtered list', async () => {
    const vietnamese = { ...post, id: 77, title: 'Bai viet tieng Viet', language: 'vi' };
    backend.listAllPublishedPosts.mockResolvedValueOnce([vietnamese]);

    const response = await fetch(`${baseUrl}/feed.xml?lang=vi`);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/rss+xml');
    expect(backend.listAllPublishedPosts).toHaveBeenCalledTimes(1);
    expect(backend.listAllPublishedPosts).toHaveBeenCalledWith({ language: 'vi' });
    expect(body).toContain('<language>vi</language>');
    expect(body).toContain(`<atom:link href="${baseUrl}/feed.xml?lang=vi" rel="self"`);
    expect(body).toContain('<title>Bai viet tieng Viet</title>');
  });

  it('keeps a feed for one language free of other languages when the backend ignores the filter', async () => {
    backend.listAllPublishedPosts.mockResolvedValue([
      { ...post, id: 1, title: 'English one', language: 'en' },
      { ...post, id: 2, title: 'Vietnamese one', language: 'vi' },
      { ...post, id: 3, title: 'Unclassified one', language: null },
    ]);

    const english = await (await fetch(`${baseUrl}/feed.xml?lang=en`)).text();
    const vietnamese = await (await fetch(`${baseUrl}/feed.xml?lang=vi`)).text();
    const full = await (await fetch(`${baseUrl}/feed.xml`)).text();

    expect(english).toContain('English one');
    expect(english).not.toContain('Vietnamese one');
    expect(english).not.toContain('Unclassified one');
    expect(vietnamese).toContain('Vietnamese one');
    expect(vietnamese).not.toContain('English one');
    expect(vietnamese).not.toContain('Unclassified one');
    expect(full).toContain('English one');
    expect(full).toContain('Vietnamese one');
    expect(full).toContain('Unclassified one');
  });

  it('asks for the full list, with no language, for the unfiltered feed and the sitemap', async () => {
    await fetch(`${baseUrl}/feed.xml`);
    await fetch(`${baseUrl}/sitemap.xml`);

    expect(backend.listAllPublishedPosts).toHaveBeenCalledTimes(2);
    for (const [args] of backend.listAllPublishedPosts.mock.calls) {
      expect(args?.language).toBeUndefined();
    }
  });

  it('serves an empty language feed as a valid 200 channel', async () => {
    backend.listAllPublishedPosts.mockResolvedValueOnce([]);

    const response = await fetch(`${baseUrl}/feed.xml?lang=vi`);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('<channel>');
    expect(body).not.toContain('<item>');
  });

  it('404s /feed.xml?lang=fr and other unknown languages without asking the backend', async () => {
    for (const search of [
      '?lang=fr',
      '?lang=EN',
      '?lang=',
      '?lang=undefined',
      '?lang=null',
      '?lang=en&lang=vi',
      '?lang=%3Cscript%3Ealert(1)%3C%2Fscript%3E',
    ]) {
      const response = await fetch(`${baseUrl}/feed.xml${search}`);
      const body = await response.text();

      expect(response.status, search).toBe(404);
      expect(body, search).not.toContain('<script>alert');
      expect(response.headers.get('content-type'), search).not.toContain('application/rss+xml');
    }
    expect(backend.listAllPublishedPosts).not.toHaveBeenCalled();
    expect(backend.listPublishedPosts).not.toHaveBeenCalled();
  });

  it('marks private and duplicate query routes noindex with clean canonicals', async () => {
    const privateResponse = await fetch(`${baseUrl}/login`, { headers: browserHeaders });
    const privateHtml = await privateResponse.text();
    expect(privateHtml).toContain('content="noindex,nofollow,noarchive"');
    expect(privateHtml).not.toContain('rel="canonical"');
    expect(privateHtml).toContain('<div id="root"></div>');
    expect(privateHtml).not.toContain('data-seo-fallback="true"');
    expect(privateHtml).toContain('<script type="module" src="/assets/app.js"></script>');
    expect(privateHtml).not.toContain('data-horizon-entry-loader="deferred"');
    expect(privateResponse.headers.get('cache-control')).toBe('no-store');

    const verifyResponse = await fetch(`${baseUrl}/verify-email?token=selector.secret`, {
      headers: browserHeaders,
    });
    const verifyHtml = await verifyResponse.text();
    expect(verifyResponse.status).toBe(200);
    expect(verifyResponse.headers.get('cache-control')).toBe('no-store');
    expect(verifyHtml).toContain('<div id="root"></div>');
    expect(verifyHtml).toContain('<script type="module" src="/assets/app.js"></script>');
    expect(verifyHtml).not.toContain('selector.secret');

    const filteredResponse = await fetch(`${baseUrl}/blog?query=api&utm_source=test`, {
      headers: browserHeaders,
    });
    const filteredHtml = await filteredResponse.text();
    expect(filteredHtml).toContain('content="noindex,follow,noarchive"');
    expect(filteredHtml).toContain(`rel="canonical" href="${baseUrl}/blog"`);
    expect(filteredHtml).toContain('<div id="root"></div>');
    expect(filteredHtml).not.toContain('data-seo-fallback="true"');
    expect(filteredHtml).toContain('<script type="module" src="/assets/app.js"></script>');
    expect(filteredHtml).not.toContain('data-horizon-entry-loader="deferred"');
  });

  it('serves public Series routes with canonical metadata and keeps management private', async () => {
    for (const pathname of ['/series', '/series/database-engineering']) {
      const response = await fetch(`${baseUrl}${pathname}`, { headers: browserHeaders });
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(html).toContain('content="index,follow,max-image-preview:large"');
      expect(html).toContain(`rel="canonical" href="${baseUrl}${pathname}"`);
      expect(html).toContain('<div id="root"></div>');
      expect(html).toContain('<script type="module" src="/assets/app.js"></script>');
      expect(html).not.toContain('Page not found');
    }

    const crawler = await fetch(`${baseUrl}/series/database-engineering`, {
      headers: crawlerHeaders,
    });
    const crawlerHtml = await crawler.text();
    expect(crawler.status).toBe(200);
    expect(crawlerHtml).toContain('<h1>Database Engineering</h1>');
    expect(crawlerHtml).toContain('Measure first, then optimize.');

    for (const pathname of ['/series/manage', '/series/manage/']) {
      const manage = await fetch(`${baseUrl}${pathname}`, { headers: browserHeaders });
      const manageHtml = await manage.text();
      expect(manage.status).toBe(200);
      expect(manage.headers.get('cache-control')).toBe('no-store');
      expect(manageHtml).toContain('content="noindex,nofollow,noarchive"');
    }
  });

  it('keeps the public Series index valid when no Series are visible', async () => {
    backend.listPublicSeries.mockResolvedValueOnce({
      items: [],
      page: 1,
      limit: 9,
      total: 0,
      totalPages: 0,
    });

    const response = await fetch(`${baseUrl}/series`, { headers: crawlerHeaders });
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('No public Series are available yet.');
    expect(html).toContain(`rel="canonical" href="${baseUrl}/series"`);
  });

  it('returns real 404 responses for unknown routes and missing assets', async () => {
    const route = await fetch(`${baseUrl}/definitely-missing`);
    expect(route.status).toBe(404);
    const routeHtml = await route.text();
    expect(routeHtml).toContain('Page not found');
    expect(routeHtml).not.toContain('src="/assets/app.js"');
    expect(routeHtml).not.toContain('data-horizon-entry-loader');

    const asset = await fetch(`${baseUrl}/missing.png`);
    expect(asset.status).toBe(404);
    expect(await asset.text()).not.toContain('<script type="module"');

    backend.getPublicSeries.mockRejectedValueOnce(
      new BackendError('missing Series', { status: 404, transient: false }),
    );
    const missingSeries = await fetch(`${baseUrl}/series/missing-series`, {
      headers: crawlerHeaders,
    });
    expect(missingSeries.status).toBe(404);
    expect(await missingSeries.text()).toContain('Page not found');
  });

  it('redirects the physical index file to the canonical root', async () => {
    const response = await fetch(`${baseUrl}/index.html`, { redirect: 'manual' });

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/');
  });

  it('permanently redirects legacy numeric article URLs to public codes', async () => {
    const getResponse = await fetch(`${baseUrl}/blog/76?utm_source=legacy`, {
      redirect: 'manual',
    });
    const headResponse = await fetch(`${baseUrl}/blog/76`, {
      method: 'HEAD',
      redirect: 'manual',
    });

    expect(getResponse.status).toBe(301);
    expect(getResponse.headers.get('location')).toBe(articlePath);
    expect(headResponse.status).toBe(301);
    expect(headResponse.headers.get('location')).toBe(articlePath);
    expect(await headResponse.text()).toBe('');
    expect(backend.getPublishedPost).not.toHaveBeenCalled();
  });

  it('maps transient backend failures to retryable 503 responses', async () => {
    backend.getPublishedPost.mockRejectedValueOnce(
      new BackendError('temporary', { status: 503, transient: true }),
    );

    const response = await fetch(`${baseUrl}${articlePath}`);

    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('60');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const html = await response.text();
    expect(html).toContain('Temporarily unavailable');
    expect(html).not.toContain('src="/assets/app.js"');
    expect(html).not.toContain('data-horizon-entry-loader');
  });

  it('supports HEAD and rejects unsupported methods', async () => {
    const getResponse = await fetch(`${baseUrl}${articlePath}`);
    const headResponse = await fetch(`${baseUrl}${articlePath}`, { method: 'HEAD' });
    expect(headResponse.status).toBe(getResponse.status);
    expect(headResponse.headers.get('content-type')).toBe(getResponse.headers.get('content-type'));
    expect(await headResponse.text()).toBe('');

    const postResponse = await fetch(`${baseUrl}${articlePath}`, { method: 'POST' });
    expect(postResponse.status).toBe(405);
    expect(postResponse.headers.get('allow')).toBe('GET, HEAD');
  });

  it('serves hashed assets immutably and streams stable post images', async () => {
    const asset = await fetch(`${baseUrl}/assets/app-ABC123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const image = await fetch(`${baseUrl}/seo/post-image/76`);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect([...new Uint8Array(await image.arrayBuffer())]).toEqual([137, 80, 78, 71]);
    expect(imageFetch).toHaveBeenCalledWith(
      'https://minio.connortran.io.vn/cover.png?X-Amz-Signature=secret',
      expect.objectContaining({ redirect: 'manual' }),
    );
  });

  it('rejects unsafe redirects and sandboxes SVG image responses', async () => {
    imageFetch.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'https://evil.example/tracker.png' },
      }),
    );

    const redirected = await fetch(`${baseUrl}/seo/post-image/76`, { redirect: 'manual' });

    expect(redirected.status).toBe(302);
    expect(redirected.headers.get('location')).toBe('/branding/horizon-app-icon-512.png');
    expect(imageFetch).toHaveBeenCalledTimes(1);

    imageFetch.mockResolvedValueOnce(
      new Response('<svg><script>alert(1)</script></svg>', {
        status: 200,
        headers: { 'content-type': 'image/svg+xml' },
      }),
    );

    const svg = await fetch(`${baseUrl}/seo/post-image/76`, { redirect: 'manual' });

    expect(svg.status).toBe(200);
    expect(svg.headers.get('content-type')).toBe('image/svg+xml');
    expect(svg.headers.get('content-security-policy')).toBe(
      'default-src \'none\'; style-src \'unsafe-inline\'; sandbox',
    );
  });

  it('rejects oversized image streams without a declared content length', async () => {
    imageFetch.mockResolvedValueOnce(
      new Response(
        Uint8Array.from({ length: 65 }, (_, index) => index),
        {
          status: 200,
          headers: { 'content-type': 'image/png' },
        },
      ),
    );

    const response = await fetch(`${baseUrl}/seo/post-image/76`, { redirect: 'manual' });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/branding/horizon-app-icon-512.png');
  });

  it('redirects missing post images to the permanent brand image', async () => {
    backend.resolvePostImageSource.mockResolvedValueOnce(undefined);

    const response = await fetch(`${baseUrl}/seo/post-image/76`, { redirect: 'manual' });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/branding/horizon-app-icon-512.png');
  });

  describe('precompressed asset delivery', () => {
    const scriptSource = 'console.log("horizon");\n'.repeat(80);
    const scriptPath = '/assets/horizon-XYZ789.js';
    let brotliBody;
    let gzipBody;

    beforeEach(async () => {
      brotliBody = brotliCompressSync(Buffer.from(scriptSource));
      gzipBody = gzipSync(Buffer.from(scriptSource), { level: 9 });
      await writeFile(join(distDir, 'assets', 'horizon-XYZ789.js'), scriptSource);
      await writeFile(join(distDir, 'assets', 'horizon-XYZ789.js.br'), brotliBody);
      await writeFile(join(distDir, 'assets', 'horizon-XYZ789.js.gz'), gzipBody);
    });

    it('prefers the brotli sibling and sends its exact bytes', async () => {
      const response = await rawRequest(`${baseUrl}${scriptPath}`, {
        headers: { 'accept-encoding': 'br, gzip' },
      });

      expect(response.status).toBe(200);
      expect(response.headers['content-encoding']).toBe('br');
      expect(response.headers['vary']).toBe('accept-encoding');
      expect(response.headers['content-type']).toBe('text/javascript; charset=utf-8');
      expect(response.headers['content-length']).toBe(String(brotliBody.byteLength));
      expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      expect(response.body.equals(brotliBody)).toBe(true);
      expect(response.body.byteLength).toBeLessThan(Buffer.byteLength(scriptSource));
    });

    it('falls back to the gzip sibling when brotli is not accepted', async () => {
      const response = await rawRequest(`${baseUrl}${scriptPath}`, {
        headers: { 'accept-encoding': 'gzip, deflate' },
      });

      expect(response.status).toBe(200);
      expect(response.headers['content-encoding']).toBe('gzip');
      expect(response.headers['vary']).toBe('accept-encoding');
      expect(response.headers['content-length']).toBe(String(gzipBody.byteLength));
      expect(response.body.equals(gzipBody)).toBe(true);
    });

    it('honours an explicit q=0 rejection of brotli', async () => {
      const response = await rawRequest(`${baseUrl}${scriptPath}`, {
        headers: { 'accept-encoding': 'br;q=0, gzip;q=1.0' },
      });

      expect(response.headers['content-encoding']).toBe('gzip');
      expect(response.body.equals(gzipBody)).toBe(true);
    });

    it('serves the raw asset but still varies when no encoding is accepted', async () => {
      const response = await rawRequest(`${baseUrl}${scriptPath}`);

      expect(response.status).toBe(200);
      expect(response.headers['content-encoding']).toBeUndefined();
      // Cloudflare must key its cache on the encoding even for this variant,
      // or one client's raw copy is replayed to clients that asked for brotli.
      expect(response.headers['vary']).toBe('accept-encoding');
      expect(response.headers['content-length']).toBe(String(Buffer.byteLength(scriptSource)));
      expect(response.body.toString()).toBe(scriptSource);
    });

    it('varies compressible assets that have no precompressed sibling', async () => {
      const response = await rawRequest(`${baseUrl}/assets/app-ABC123.js`, {
        headers: { 'accept-encoding': 'br, gzip' },
      });

      expect(response.status).toBe(200);
      expect(response.headers['content-encoding']).toBeUndefined();
      expect(response.headers['vary']).toBe('accept-encoding');
      expect(response.body.toString()).toBe('console.log("app")');
    });

    it('keeps HEAD requests consistent with the negotiated encoding', async () => {
      const response = await rawRequest(`${baseUrl}${scriptPath}`, {
        method: 'HEAD',
        headers: { 'accept-encoding': 'br' },
      });

      expect(response.status).toBe(200);
      expect(response.headers['content-encoding']).toBe('br');
      expect(response.headers['content-length']).toBe(String(brotliBody.byteLength));
      expect(response.body.byteLength).toBe(0);
    });

    it('never serves the encoded siblings as assets of their own', async () => {
      for (const pathname of [`${scriptPath}.br`, `${scriptPath}.gz`]) {
        const response = await rawRequest(`${baseUrl}${pathname}`, {
          headers: { 'accept-encoding': 'br, gzip' },
        });

        expect(response.status).toBe(404);
        expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
        expect(response.headers['content-encoding']).toBeUndefined();
        expect(response.body.toString()).toBe('Asset not found');
      }
    });
  });
});

import { describe, expect, it, vi } from 'vitest';
import { createBackendClient, createCache, BackendError } from './backend.mjs';
import { createSeoConfig } from './config.mjs';
import { parseAuthorRouteSegment } from './urls.mjs';

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const post = (overrides = {}) => ({
  id: 76,
  title: 'API Performance',
  content_markdown: 'Measure first.\n\n![cover](media://37)',
  created_at: '2026-05-31T15:35:12.405931Z',
  updated_at: '2026-05-31T15:57:35.464126Z',
  status: 'published',
  owner: { id: 1, name: 'Connor Tran' },
  tags: [{ name: 'api' }],
  ...overrides,
});

const postSummary = (overrides = {}) => ({
  id: 76,
  title: 'API Performance',
  excerpt: '<br /1.00 _Measure first, then optimize the slowest path._',
  reading_time: 12,
  cover_image: 'media://37',
  published_at: '2026-05-31T15:57:35.463866Z',
  created_at: '2026-05-31T15:35:12.405931Z',
  updated_at: '2026-05-31T15:57:35.464126Z',
  status: 'published',
  owner: { id: 1, name: 'Connor Tran' },
  tags: [{ name: 'api' }],
  ...overrides,
});

const seriesSummary = (overrides = {}) => ({
  id: 9,
  slug: 'database-engineering',
  title: 'Database Engineering',
  description: 'Practical database design.',
  author: { id: 1, name: 'Connor Tran' },
  part_count: 2,
  updated_at: '2026-06-12T10:00:00Z',
  ...overrides,
});

const publicSeries = (overrides = {}) => ({
  ...seriesSummary(),
  parts: [
    {
      post_id: 76,
      title: 'API Performance',
      excerpt: 'Measure first.',
      reading_time: 6,
      tags: [{ id: 3, name: 'api' }],
      position: 1,
      published_at: '2026-06-10T10:00:00Z',
    },
  ],
  ...overrides,
});

describe('SEO backend adapter', () => {
  it('falls back across backend hosts and normalizes a published post', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('primary unavailable'))
      .mockResolvedValueOnce(jsonResponse({ data: post() }));
    const config = {
      ...createSeoConfig({ BE_HOST: 'https://primary.example' }),
      backendHosts: ['https://primary.example', 'https://fallback.example'],
    };
    const backend = createBackendClient(config, { fetchImpl });

    await expect(backend.getPublishedPost('76')).resolves.toMatchObject({
      id: 76,
      title: 'API Performance',
      contentMarkdown: 'Measure first.\n\n![cover](media://37)',
      hasImage: true,
      status: 'published',
      author: { id: 1, name: 'Connor Tran', slug: 'connor-tran' },
      tags: ['api'],
    });
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      'https://primary.example/posts/76',
      'https://fallback.example/posts/76',
    ]);
  });

  it('carries a valid original_url and drops an invalid one', async () => {
    const original = async (value) => {
      const backend = createBackendClient(createSeoConfig({}), {
        fetchImpl: vi.fn().mockResolvedValue(jsonResponse({ data: post({ original_url: value }) })),
      });
      return (await backend.getPublishedPost('76')).originalUrl;
    };

    await expect(original('https://dev.to/me/original?x=1')).resolves.toBe(
      'https://dev.to/me/original?x=1',
    );
    for (const value of [
      'javascript:alert(1)',
      'data:text/html,x',
      '/relative',
      'https://user:pw@dev.to/a',
      `https://dev.to/${'a'.repeat(2049)}`,
      '',
      null,
      undefined,
      42,
    ]) {
      await expect(original(value), String(value)).resolves.toBeUndefined();
    }
  });

  it('marks posts without a representative image', async () => {
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl: vi
        .fn()
        .mockResolvedValue(jsonResponse({ data: post({ content_markdown: 'Text only.' }) })),
    });

    await expect(backend.getPublishedPost('76')).resolves.toMatchObject({
      id: 76,
      hasImage: false,
    });
  });

  it('maps missing and non-published records to not found', async () => {
    const missing = createBackendClient(createSeoConfig({}), {
      fetchImpl: vi.fn().mockResolvedValue(jsonResponse({ error: 'not found' }, 404)),
    });
    await expect(missing.getPublishedPost('999')).rejects.toMatchObject({
      name: 'BackendError',
      status: 404,
      transient: false,
    });

    const draft = createBackendClient(createSeoConfig({}), {
      fetchImpl: vi.fn().mockResolvedValue(jsonResponse({ data: post({ status: 'draft' }) })),
    });
    const draftRequest = draft.getPublishedPost('76');
    await expect(draftRequest).rejects.toBeInstanceOf(BackendError);
    await expect(draftRequest).rejects.toMatchObject({ status: 404 });
  });

  it('loads every published page exactly once', async () => {
    const fetchImpl = vi.fn(async (url) => {
      const parsed = new URL(url);
      const page = Number(parsed.searchParams.get('page'));
      return jsonResponse({
        data: page === 1 ? [post({ id: 3 }), post({ id: 2 })] : [post({ id: 1 })],
        page,
        limit: 2,
        total: 3,
      });
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const posts = await backend.listAllPublishedPosts({ limit: 2 });

    expect(posts.map((item) => item.id)).toEqual([3, 2, 1]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('loads compact published summaries for public listing pages', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        data: [postSummary()],
        page: 1,
        limit: 9,
        total: 1,
      }),
    );
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.listPublishedPostSummaries({ page: 1, limit: 9 })).resolves.toMatchObject({
      page: 1,
      limit: 9,
      total: 1,
      posts: [
        {
          id: 76,
          title: 'API Performance',
          description: 'Measure first, then optimize the slowest path.',
          readingTime: 12,
          hasImage: true,
          createdAt: '2026-05-31T15:57:35.463866Z',
          author: { id: 1, name: 'Connor Tran', slug: 'connor-tran' },
          tags: ['api'],
        },
      ],
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://blog-api.connortran.io.vn/posts/summaries?page=1&limit=9&status=published',
      expect.any(Object),
    );
  });

  it('loads one tag from summaries filtered by tags', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        data: [postSummary({ tags: [{ name: 'c++' }] })],
        page: 2,
        limit: 9,
        total: 12,
      }),
    );
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.listTagPostSummaries('c++', { page: 2, limit: 9 })).resolves.toMatchObject({
      page: 2,
      limit: 9,
      total: 12,
      posts: [{ id: 76, tags: ['c++'] }],
    });

    const requested = new URL(fetchImpl.mock.calls[0][0]);
    expect(requested.pathname).toBe('/posts/summaries');
    expect(requested.searchParams.get('tags')).toBe('c++');
    expect(requested.searchParams.get('page')).toBe('2');
    expect(requested.searchParams.get('limit')).toBe('9');
    expect(requested.searchParams.get('status')).toBe('published');
  });

  it('sends a tag that needs encoding as one intact query value', async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url) => {
      const tag = new URL(url).searchParams.get('tags');
      return jsonResponse({
        data: [postSummary({ tags: [{ name: tag }] })],
        page: 1,
        limit: 9,
        total: 1,
      });
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (const tag of ['khoa-học', 'c#', 'a/b', '100%', 'a&b=c']) {
      await backend.listTagPostSummaries(tag, { page: 1, limit: 9 });
      const requested = new URL(fetchImpl.mock.calls.at(-1)[0]);
      expect(requested.searchParams.get('tags')).toBe(tag);
      expect([...requested.searchParams.keys()]).toEqual(['tags', 'page', 'limit', 'status']);
    }
  });

  it('keeps two tags apart in the cache', async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url) => {
      const tag = new URL(url).searchParams.get('tags');
      return jsonResponse({
        data: [postSummary({ tags: [{ name: tag }] })],
        page: 1,
        limit: 9,
        total: 1,
      });
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await backend.listTagPostSummaries('react', { page: 1, limit: 9 });
    await backend.listTagPostSummaries('vue', { page: 1, limit: 9 });
    await backend.listTagPostSummaries('react', { page: 1, limit: 9 });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('refuses, and does not cache, a result whose posts do not carry the tag', async () => {
    // What the real backend returns for a tag it cannot resolve: the whole archive.
    const fetchImpl = vi.fn().mockImplementation(async () =>
      jsonResponse({ data: [postSummary()], page: 1, limit: 9, total: 40 }),
    );
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(backend.listTagPostSummaries('made-up', { page: 1, limit: 9 })).rejects.toMatchObject({
        status: 404,
        transient: false,
      });
    }
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not cache an archive page past the end', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ data: [], page: 4, limit: 9, total: 20 }));
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(backend.listPublishedPostSummaries({ page: 4, limit: 9 })).resolves.toMatchObject({
        posts: [],
        total: 20,
      });
    }
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('still caches an archive page that is in range', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ data: [postSummary()], page: 1, limit: 9, total: 1 }));
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await backend.listPublishedPostSummaries({ page: 1, limit: 9 });
    await backend.listPublishedPostSummaries({ page: 1, limit: 9 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses, and does not cache, a tag page past the end', async () => {
    // An empty page of a real tag, and a page number beyond the last page.
    for (const body of [
      { data: [], page: 5, limit: 9, total: 12 },
      { data: [postSummary({ tags: [{ name: 'react' }] })], page: 5, limit: 9, total: 12 },
    ]) {
      const fetchImpl = vi.fn().mockImplementation(async () => jsonResponse(body));
      const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

      for (let attempt = 0; attempt < 2; attempt += 1) {
        await expect(backend.listTagPostSummaries('react', { page: 5, limit: 9 })).rejects.toMatchObject({
          status: 404,
          transient: false,
        });
      }
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    }
  });

  it('refuses a result with no posts for the tag', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ data: [], page: 1, limit: 9, total: 0 }));
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.listTagPostSummaries('react', { page: 1, limit: 9 })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('loads public Series summaries and enriched detail', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('/series?')) {
        return jsonResponse({
          data: [seriesSummary()],
          pagination: { page: 1, limit: 9, total: 1, total_pages: 1 },
        });
      }
      if (url.endsWith('/series/database-engineering')) {
        return jsonResponse({ data: publicSeries() });
      }
      throw new Error(`unexpected ${url}`);
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.listPublicSeries()).resolves.toMatchObject({
      items: [{ id: 9, slug: 'database-engineering', partCount: 2 }],
      totalPages: 1,
    });
    await expect(backend.getPublicSeries('database-engineering')).resolves.toMatchObject({
      id: 9,
      partCount: 1,
      parts: [{ postId: 76, readingTime: 6, tags: ['api'] }],
    });
  });

  it('does not use the public site origin as a backend host', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        data: [postSummary()],
        page: 1,
        limit: 9,
        total: 1,
      }),
    );
    const backend = createBackendClient(
      createSeoConfig({
        BE_HOST: 'https://blog.connortran.io.vn',
        PUBLIC_SITE_URL: 'https://blog.connortran.io.vn',
      }),
      { fetchImpl },
    );

    await expect(backend.listPublishedPostSummaries({ page: 1, limit: 9 })).resolves.toMatchObject({
      posts: [{ id: 76 }],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(
      'https://blog-api.connortran.io.vn/posts/summaries?page=1&limit=9&status=published',
    );
  });

  it('removes repeated malformed break prefixes from summary excerpts', async () => {
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl: vi.fn().mockResolvedValue(
        jsonResponse({
          data: [
            postSummary({
              excerpt: '<br /1.00 <br /Leo A clean description after generated artifacts.',
            }),
          ],
          page: 1,
          limit: 9,
          total: 1,
        }),
      ),
    });

    await expect(backend.listPublishedPostSummaries()).resolves.toMatchObject({
      posts: [{ description: 'Leo A clean description after generated artifacts.' }],
    });
  });

  const authorFetch = ({ profiles, posts }) =>
    vi.fn(async (url) => {
      const profile = url.match(/\/users\/([^/]+)\/public-profile/);
      if (profile) {
        const data = profiles[profile[1]];
        if (data === 'bad-request') return jsonResponse({ error: 'Invalid user ID' }, 400);
        if (!data) return jsonResponse({ error: 'not found' }, 404);
        return jsonResponse({ data });
      }
      if (url.includes('/posts/summaries')) {
        const params = new URL(url).searchParams;
        const limit = Number(params.get('limit'));
        const page = Number(params.get('page'));
        const owned = posts.filter((item) => String(item.owner.id) === params.get('user_id'));
        return jsonResponse({
          data: owned.slice((page - 1) * limit, page * limit),
          page,
          limit,
          total: owned.length,
        });
      }
      return jsonResponse({ data: posts, page: 1, limit: 100, total: posts.length });
    });

  const connor = { id: 1, name: 'Connor Tran', bio: 'Backend engineer and writer.' };
  const route = (segment) => parseAuthorRouteSegment(segment);

  it('resolves an author by code and paginates posts', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: connor },
      posts: [post({ id: 2 }), post({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(
      backend.resolveAuthor(route('connor-tran-aa1K2Lroie'), { page: 2, limit: 1 }),
    ).resolves.toMatchObject({
      id: '1',
      name: 'Connor Tran',
      slug: 'connor-tran',
      path: '/authors/connor-tran-aa1K2Lroie',
      bio: 'Backend engineer and writer.',
      page: 2,
      limit: 1,
      total: 2,
      posts: [{ id: 1, author: { path: '/authors/connor-tran-aa1K2Lroie' } }],
    });
  });

  it('resolves a legacy slug and a legacy numeric id to the same author', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: connor },
      posts: [post({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.resolveAuthor(route('connor-tran'))).resolves.toMatchObject({
      id: '1',
      path: '/authors/connor-tran-aa1K2Lroie',
    });
    await expect(backend.resolveAuthor(route('1'))).resolves.toMatchObject({ id: '1' });
  });

  it('resolves an accented legacy slug in both spellings', async () => {
    const accented = { id: 2, name: 'Cảnh Trần' };
    const fetchImpl = authorFetch({
      profiles: { 2: accented },
      posts: [post({ id: 5, owner: accented })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.resolveAuthor(route('canh-tran'))).resolves.toMatchObject({ id: '2' });
    await expect(backend.resolveAuthor(route('cnh-trn'))).resolves.toMatchObject({ id: '2' });
  });

  it('reads a legacy slug whose last word decodes out of range as a slug, with no profile request', async () => {
    const peter = { id: 5, name: 'Peter Abrahamsen' };
    const fetchImpl = authorFetch({
      profiles: { 5: peter },
      posts: [post({ id: 9, owner: peter })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.resolveAuthor(route('peter-abrahamsen'))).resolves.toMatchObject({
      id: '5',
      path: expect.stringMatching(/^\/authors\/peter-abrahamsen-a[0-9A-Za-z]{9}$/),
    });
    const profileCalls = fetchImpl.mock.calls.filter(([url]) => url.includes('/public-profile'));
    expect(profileCalls.map(([url]) => url)).not.toContainEqual(
      expect.stringContaining('62897548942388'),
    );
  });

  it('has no author route for a numeric id above the database range', () => {
    expect(route('3000000000')).toBeUndefined();
    expect(route('2147483647')).toMatchObject({ form: 'legacy-id', id: '2147483647' });
  });

  it('does not cache a past-the-end author listing page', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: connor },
      posts: [postSummary({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(backend.listAuthorPostSummaries('1', { page: 7, limit: 6 })).resolves.toMatchObject({
        posts: [],
        total: 1,
      });
    }
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    await backend.listAuthorPostSummaries('1', { page: 1, limit: 6 });
    await backend.listAuthorPostSummaries('1', { page: 1, limit: 6 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('answers 404, not a backend error, for an unknown author code', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: 'bad-request' },
      posts: [post({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.resolveAuthor(route('nobody-aa1K2Lroie'))).rejects.toMatchObject({
      status: 404,
    });
  });

  it('loads author posts from summaries filtered by user_id', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: connor },
      posts: [
        postSummary({ id: 2, excerpt: 'Second excerpt.' }),
        postSummary({ id: 1 }),
        postSummary({ id: 3, owner: { id: 2, name: 'Someone Else' } }),
      ],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const author = await backend.resolveAuthor(route('connor-tran-aa1K2Lroie'), {
      page: 1,
      limit: 6,
    });

    expect(author).toMatchObject({
      total: 2,
      posts: [{ id: 2, description: 'Second excerpt.' }, { id: 1 }],
    });
    const requested = fetchImpl.mock.calls.map(([url]) => {
      const { pathname, search } = new URL(url);
      return `${pathname}${search}`;
    });
    expect(requested).toContain('/posts/summaries?user_id=1&page=1&limit=6&status=published');
  });

  it('does not fetch /posts for a coded author page', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: connor },
      posts: [postSummary({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await backend.resolveAuthor(route('connor-tran-aa1K2Lroie'));

    const requested = fetchImpl.mock.calls.map(([url]) => new URL(url).pathname);
    expect(requested).not.toContain('/posts');
    expect(requested).toContain('/posts/summaries');
  });

  it('404s an author page past the last page', async () => {
    const fetchImpl = authorFetch({
      profiles: { 1: connor },
      posts: [postSummary({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(
      backend.resolveAuthor(route('connor-tran-aa1K2Lroie'), { page: 2, limit: 6 }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('separates two authors with the same name', async () => {
    const second = { id: 2, name: 'Connor Tran' };
    const fetchImpl = authorFetch({
      profiles: { 1: connor, 2: second },
      posts: [post({ id: 3, owner: second }), post({ id: 1 })],
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const first = await backend.resolveAuthor(route('connor-tran-aa1K2Lroie'));
    const other = await backend.resolveAuthor(route('connor-tran-aKEBcbbuWx'));

    expect(first).toMatchObject({ id: '1', total: 1, posts: [{ id: 1 }] });
    expect(other).toMatchObject({ id: '2', total: 1, posts: [{ id: 3 }] });
    expect(first.path).not.toBe(other.path);
  });

  it('resolves protected image tokens but never returns a disallowed host', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (url.endsWith('/posts/76')) return jsonResponse({ data: post() });
      if (url.endsWith('/media/resolve')) {
        return jsonResponse({
          data: [{ media_id: 37, signed_url: 'https://minio.connortran.io.vn/post.png?X-Amz=1' }],
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.resolvePostImageSource('76')).resolves.toBe(
      'https://minio.connortran.io.vn/post.png?X-Amz=1',
    );

    const unsafe = createBackendClient(createSeoConfig({}), {
      fetchImpl: vi.fn(async (url) => {
        if (url.endsWith('/posts/76')) {
          return jsonResponse({
            data: post({ content_markdown: '![cover](https://evil.example/tracker.png)' }),
          });
        }
        throw new Error(`unexpected ${url}`);
      }),
    });
    await expect(unsafe.getPublishedPost('76')).resolves.toMatchObject({ hasImage: false });
    await expect(unsafe.resolvePostImageSource('76')).resolves.toBeUndefined();
  });

  describe('chosen cover image', () => {
    const resolveBackend = (record, signedUrl, requested = []) =>
      createBackendClient(createSeoConfig({}), {
        fetchImpl: vi.fn(async (url, init) => {
          if (url.endsWith('/posts/76')) return jsonResponse({ data: record });
          if (url.endsWith('/media/resolve')) {
            requested.push(JSON.parse(init.body).media_ids);
            return jsonResponse({ data: [{ media_id: requested.at(-1)[0], signed_url: signedUrl }] });
          }
          throw new Error(`unexpected ${url}`);
        }),
      });

    it('serves the chosen cover as the post image', async () => {
      const requested = [];
      const backend = resolveBackend(
        post({ cover_media_id: 52 }),
        'https://minio.connortran.io.vn/chosen.png?X-Amz=1',
        requested,
      );

      await expect(backend.resolvePostImageSource('76')).resolves.toBe(
        'https://minio.connortran.io.vn/chosen.png?X-Amz=1',
      );
      expect(requested).toEqual([[52]]);
    });

    it('counts a chosen cover as an image even when the body has none', async () => {
      const backend = resolveBackend(
        post({ cover_media_id: 52, content_markdown: 'Text only.' }),
        'https://minio.connortran.io.vn/chosen.png',
      );

      await expect(backend.getPublishedPost('76')).resolves.toMatchObject({
        coverMediaId: 52,
        hasImage: true,
      });
    });

    it('falls back to the first image without a cover', async () => {
      const requested = [];
      const backend = resolveBackend(
        post({ cover_media_id: null }),
        'https://minio.connortran.io.vn/first.png',
        requested,
      );

      await expect(backend.resolvePostImageSource('76')).resolves.toBe(
        'https://minio.connortran.io.vn/first.png',
      );
      expect(requested).toEqual([[37]]);
    });

    it('ignores a non-integer cover_media_id', async () => {
      for (const bad of [0, -3, 2.5, '52', Number.MAX_SAFE_INTEGER + 2]) {
        const requested = [];
        const backend = resolveBackend(
          post({ cover_media_id: bad }),
          'https://minio.connortran.io.vn/first.png',
          requested,
        );

        await expect(backend.getPublishedPost('76')).resolves.toMatchObject({
          coverMediaId: undefined,
        });
        await backend.resolvePostImageSource('76');
        expect(requested).toEqual([[37]]);
      }
    });

    it('still refuses a cover that resolves to a host outside the allow-list', async () => {
      const backend = resolveBackend(
        post({ cover_media_id: 52 }),
        'https://evil.example/chosen.png',
      );

      await expect(backend.resolvePostImageSource('76')).resolves.toBeUndefined();
    });
  });

  it('serves a stale successful value during a transient failure', async () => {
    let now = 1000;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ data: post() }))
      .mockRejectedValueOnce(new Error('temporary outage'));
    const config = { ...createSeoConfig({}), cacheTtlMs: 10, staleTtlMs: 1000 };
    const backend = createBackendClient(config, { fetchImpl, now: () => now });

    await expect(backend.getPublishedPost('76')).resolves.toMatchObject({ id: 76 });
    now = 1100;
    await expect(backend.getPublishedPost('76')).resolves.toMatchObject({ id: 76 });
  });
});

describe('createCache', () => {
  const cache = (maxEntries) =>
    createCache({ ttlMs: 60_000, staleTtlMs: 120_000, now: () => 0, maxEntries });

  it('evicts the oldest entry once it holds more than its maximum', async () => {
    const small = cache(3);
    const loader = vi.fn(async () => 'value');

    for (const key of ['a', 'b', 'c', 'd']) await small.load(key, loader);
    expect(loader).toHaveBeenCalledTimes(4);

    await small.load('d', loader);
    await small.load('c', loader);
    await small.load('b', loader);
    expect(loader).toHaveBeenCalledTimes(4);

    await small.load('a', loader);
    expect(loader).toHaveBeenCalledTimes(5);
  });

  it('keeps an entry that is read fresh from being the next one evicted', async () => {
    const small = cache(3);
    const loader = vi.fn(async () => 'value');

    for (const key of ['home', 'a', 'b']) await small.load(key, loader);
    await small.load('home', loader);
    await small.load('d', loader);
    expect(loader).toHaveBeenCalledTimes(4);

    await small.load('home', loader);
    expect(loader).toHaveBeenCalledTimes(4);

    await small.load('a', loader);
    expect(loader).toHaveBeenCalledTimes(5);
  });

  it('does not store a value its caller marks as not cacheable, and still shares the in-flight load', async () => {
    const small = cache(3);
    let release;
    const loader = vi.fn(() => new Promise((resolve) => (release = () => resolve('empty'))));

    const first = small.load('k', loader, { cacheable: () => false });
    const second = small.load('k', loader, { cacheable: () => false });
    await Promise.resolve();
    release();
    await expect(Promise.all([first, second])).resolves.toEqual(['empty', 'empty']);
    expect(loader).toHaveBeenCalledTimes(1);

    const again = small.load('k', loader, { cacheable: () => false });
    await Promise.resolve();
    release();
    await again;
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('holds at most 500 entries by default', async () => {
    const big = createCache({ ttlMs: 60_000, staleTtlMs: 120_000, now: () => 0 });
    const loader = vi.fn(async () => 'value');

    for (let index = 0; index < 501; index += 1) await big.load(`key-${index}`, loader);
    await big.load('key-500', loader);
    await big.load('key-1', loader);
    expect(loader).toHaveBeenCalledTimes(501);

    await big.load('key-0', loader);
    expect(loader).toHaveBeenCalledTimes(502);
  });
});

const topicRef = { id: 3, slug: 'engineering', name: 'Engineering' };

const topicDetail = (overrides = {}) => ({
  id: 3,
  slug: 'engineering',
  name: 'Engineering',
  description: 'How software gets built.',
  hidden: false,
  post_count: 12,
  top_authors: [
    { id: 7, name: 'Ada', avatar_url: 'https://cdn.example.com/a.png', post_count: 5 },
    { id: 0, name: 'Broken', post_count: 1 },
  ],
  ...overrides,
});

describe('SEO backend adapter topics', () => {
  it('maps topic and language on posts and summaries', async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url) => {
      const { pathname } = new URL(url);
      if (pathname === '/posts/summaries') {
        return jsonResponse({
          data: [postSummary({ topic: topicRef, language: 'vi' })],
          page: 1,
          limit: 9,
          total: 1,
        });
      }
      return jsonResponse({ data: [post({ topic: topicRef, language: 'en' })], page: 1, limit: 100, total: 1 });
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const summaries = await backend.listPublishedPostSummaries({ page: 1, limit: 9 });
    expect(summaries.posts[0]).toMatchObject({
      topic: { slug: 'engineering', name: 'Engineering' },
      language: 'vi',
    });
    const full = await backend.listPublishedPosts({ page: 1, limit: 100 });
    expect(full.posts[0]).toMatchObject({
      topic: { slug: 'engineering', name: 'Engineering' },
      language: 'en',
    });
  });

  it('maps a malformed topic or language to null', async () => {
    const bad = [
      { id: 1, slug: 'Engineering', name: 'Engineering' },
      { id: 1, slug: '//evil.com', name: 'Engineering' },
      { id: 1, slug: 'engineering', name: '  ' },
      'engineering',
      null,
      undefined,
    ];
    for (const topic of bad) {
      const fetchImpl = vi.fn().mockImplementation(async () =>
        jsonResponse({
          data: [postSummary({ topic, language: 'fr' })],
          page: 1,
          limit: 9,
          total: 1,
        }),
      );
      const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

      const { posts } = await backend.listPublishedPostSummaries({ page: 1, limit: 9 });
      expect(posts[0].topic).toBeNull();
      expect(posts[0].language).toBeNull();
    }
  });

  it('loads a topic and does not cache an unknown one', async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url) => {
      const { pathname } = new URL(url);
      return pathname === '/topics/engineering'
        ? jsonResponse({ data: topicDetail() })
        : jsonResponse({ error: 'Topic not found' }, 404);
    });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.getPublicTopic('engineering')).resolves.toEqual({
      id: 3,
      slug: 'engineering',
      name: 'Engineering',
      description: 'How software gets built.',
      hidden: false,
      postCount: 12,
      topAuthors: [
        { id: 7, name: 'Ada', avatarUrl: 'https://cdn.example.com/a.png', postCount: 5 },
      ],
    });
    await backend.getPublicTopic('engineering');
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(backend.getPublicTopic('nope')).rejects.toMatchObject({
        status: 404,
        transient: false,
      });
    }
    // The unknown slug is asked once; its 404 is remembered apart from the cache.
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('asks nothing for a slug that is not a slug', async () => {
    const fetchImpl = vi.fn();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (const slug of ['Engineering', '//evil.com', 'a b', '', 'a'.repeat(65)]) {
      await expect(backend.getPublicTopic(slug)).rejects.toMatchObject({ status: 404 });
      await expect(backend.listTopicPostSummaries(slug, { page: 1, limit: 9 })).rejects.toMatchObject({
        status: 404,
      });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('treats a topic answered for another slug as unknown', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ data: topicDetail({ slug: 'design' }) }));
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(backend.getPublicTopic('engineering')).rejects.toMatchObject({ status: 404 });
  });

  it('keeps a rate limit answer transient and serves a stale topic instead', async () => {
    let now = 0;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ data: topicDetail() }))
      .mockResolvedValue(jsonResponse({ error: 'rate limited' }, 429));
    const config = createSeoConfig({});
    const backend = createBackendClient(config, { fetchImpl, now: () => now });

    await backend.getPublicTopic('engineering');
    now += config.cacheTtlMs + 1;
    await expect(backend.getPublicTopic('engineering')).resolves.toMatchObject({ slug: 'engineering' });
    await expect(backend.getPublicTopic('design')).rejects.toMatchObject({
      status: 503,
      transient: true,
    });
  });

  it('loads the summaries of a topic filtered by topic', async () => {
    const fetchImpl = vi.fn().mockImplementation(async () =>
      jsonResponse({
        data: [postSummary({ topic: topicRef })],
        page: 2,
        limit: 9,
        total: 12,
      }),
    );
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(
      backend.listTopicPostSummaries('engineering', { page: 2, limit: 9 }),
    ).resolves.toMatchObject({ page: 2, limit: 9, total: 12, posts: [{ id: 76 }] });

    const requested = new URL(fetchImpl.mock.calls[0][0]);
    expect(requested.pathname).toBe('/posts/summaries');
    expect([...requested.searchParams.keys()]).toEqual(['topic', 'page', 'limit', 'status']);
    expect(requested.searchParams.get('topic')).toBe('engineering');
    expect(requested.searchParams.get('status')).toBe('published');

    await backend.listTopicPostSummaries('engineering', { page: 2, limit: 9 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses, and does not cache, a result whose posts do not carry the topic', async () => {
    const bodies = [
      // Whole archive: posts of other topics, or of none.
      { data: [postSummary({ topic: { id: 9, slug: 'design', name: 'Design' } })], page: 1, limit: 9, total: 40 },
      { data: [postSummary({ topic: null })], page: 1, limit: 9, total: 40 },
      {
        data: [postSummary({ topic: topicRef }), postSummary({ id: 77, topic: null })],
        page: 1,
        limit: 9,
        total: 40,
      },
    ];
    for (const body of bodies) {
      const fetchImpl = vi.fn().mockImplementation(async () => jsonResponse(body));
      const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

      for (let attempt = 0; attempt < 2; attempt += 1) {
        await expect(
          backend.listTopicPostSummaries('engineering', { page: 1, limit: 9 }),
        ).rejects.toMatchObject({ status: 404, transient: false });
      }
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    }
  });

  it('refuses, and does not cache, a topic page past the end', async () => {
    for (const body of [
      { data: [], page: 5, limit: 9, total: 12 },
      { data: [], page: 5, limit: 9, total: 0 },
    ]) {
      const fetchImpl = vi.fn().mockImplementation(async () => jsonResponse(body));
      const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

      for (let attempt = 0; attempt < 2; attempt += 1) {
        await expect(
          backend.listTopicPostSummaries('engineering', { page: 5, limit: 9 }),
        ).rejects.toMatchObject({ status: 404, transient: false });
      }
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    }
  });

  it('returns page 1 of an empty topic', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ data: [], page: 1, limit: 9, total: 0 }));
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await expect(
      backend.listTopicPostSummaries('engineering', { page: 1, limit: 9 }),
    ).resolves.toMatchObject({ posts: [], total: 0 });
  });

  it('does not cache an empty page 1, which is what any made-up slug answers', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ data: [], page: 1, limit: 9, total: 0 }));
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await backend.listTopicPostSummaries('made-up', { page: 1, limit: 9 });
    }
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('loads the visible topic list in one cached request', async () => {
    const fetchImpl = vi.fn().mockImplementation(async () =>
      jsonResponse({
        data: [
          { id: 3, slug: 'engineering', name: 'Engineering', description: 'x', post_count: 12 },
          { id: 4, slug: 'ai', name: 'AI', description: '', post_count: 0 },
          { id: 5, slug: 'Bad Slug', name: 'Bad', post_count: 2 },
          { id: 6, slug: 'design', name: '  ', post_count: 2 },
          { id: 7, slug: 'life', name: 'Life', post_count: 'many' },
        ],
      }),
    );
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const expected = [
      { slug: 'engineering', name: 'Engineering', postCount: 12 },
      { slug: 'ai', name: 'AI', postCount: 0 },
    ];
    await expect(backend.listPublicTopics()).resolves.toEqual(expected);
    await expect(backend.listPublicTopics()).resolves.toEqual(expected);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(new URL(fetchImpl.mock.calls[0][0]).pathname).toBe('/topics');
  });
});

describe('SEO backend adapter language lists', () => {
  const pagedFetch = () =>
    vi.fn(async (url) => {
      const parsed = new URL(url);
      const language = parsed.searchParams.get('language');
      return jsonResponse({
        data: [post({ id: language === 'vi' ? 2 : 1, language })],
        page: 1,
        limit: 100,
        total: 1,
      });
    });

  it('asks /posts with language=vi for a language feed', async () => {
    const fetchImpl = pagedFetch();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const posts = await backend.listAllPublishedPosts({ language: 'vi' });

    expect(posts.map((item) => item.id)).toEqual([2]);
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.pathname).toBe('/posts');
    expect(url.searchParams.get('language')).toBe('vi');
    expect(url.searchParams.get('status')).toBe('published');
  });

  it('keeps the full-list request unchanged without a language', async () => {
    const fetchImpl = pagedFetch();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    await backend.listAllPublishedPosts();
    await backend.listAllPublishedPosts({ language: undefined });

    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.searchParams.has('language')).toBe(false);
    expect(url.search).not.toMatch(/undefined|null|language/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('treats an empty or null language as all languages, like the backend', async () => {
    const fetchImpl = pagedFetch();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (const language of [undefined, null, '']) {
      await expect(backend.listAllPublishedPosts({ language })).resolves.toHaveLength(1);
      await expect(backend.listPublishedPosts({ language })).resolves.toBeDefined();
    }

    // One list request, one first-page request: every empty form shares the `all` cache key.
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.search).not.toMatch(/language|undefined|null/);
  });

  it('keeps the language lists apart in the cache', async () => {
    const fetchImpl = pagedFetch();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const all = await backend.listAllPublishedPosts();
    const vi_ = await backend.listAllPublishedPosts({ language: 'vi' });
    const en = await backend.listAllPublishedPosts({ language: 'en' });
    await backend.listAllPublishedPosts({ language: 'vi' });

    expect(all.map((item) => item.id)).toEqual([1]);
    expect(vi_.map((item) => item.id)).toEqual([2]);
    expect(en.map((item) => item.id)).toEqual([1]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('refuses a language it does not know, without asking the backend or caching it', async () => {
    const fetchImpl = pagedFetch();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    for (const language of ['fr', 'EN', 'undefined', 'null', '<script>']) {
      await expect(backend.listAllPublishedPosts({ language })).rejects.toMatchObject({
        status: 404,
        transient: false,
      });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from 'vitest';
import { createSeoConfig } from './config.mjs';
import {
  classifyRoute,
  firstForwardedValue,
  getRequestOrigin,
  getSafeAssetPath,
  slugify,
  toCanonicalUrl,
  toPublicPostPath,
} from './urls.mjs';

const articlePath = toPublicPostPath(76);

describe('SEO URL policy', () => {
  it('uses one configured canonical origin even with comma-separated proxy headers', () => {
    const config = createSeoConfig({});
    const request = {
      headers: {
        host: 'internal:3000',
        'x-forwarded-host': 'internal, blog.connortran.io.vn',
        'x-forwarded-proto': 'http, https',
      },
    };

    expect(firstForwardedValue('http, https')).toBe('http');
    expect(getRequestOrigin(request, config)).toBe('https://blog.connortran.io.vn');
    expect(
      getRequestOrigin(request, createSeoConfig({ PUBLIC_SITE_URL: 'http://localhost:3100/' })),
    ).toBe('http://localhost:3100');
  });

  it('builds safe slugs and absolute canonical URLs', () => {
    expect(slugify(' Connor Trần  ')).toBe('connor-tran');
    expect(toCanonicalUrl('https://blog.connortran.io.vn', '/blog?page=2')).toBe(
      'https://blog.connortran.io.vn/blog?page=2',
    );
  });

  it('classifies clean public and discovery routes as indexable', () => {
    expect(classifyRoute(new URL('https://example.com/'))).toMatchObject({
      kind: 'home',
      indexing: 'index-follow',
      canonicalPath: '/',
    });
    expect(classifyRoute(new URL(`https://example.com${articlePath}`))).toMatchObject({
      kind: 'article',
      id: '76',
      indexing: 'index-follow',
      canonicalPath: articlePath,
    });
    expect(classifyRoute(new URL('https://example.com/blog/76'))).toMatchObject({
      kind: 'legacy-article',
      id: '76',
      indexing: 'noindex-nofollow',
      canonicalPath: articlePath,
    });
    expect(classifyRoute(new URL('https://example.com/sitemap.xml'))).toMatchObject({
      kind: 'sitemap',
      indexing: 'noindex-nofollow',
    });
    expect(classifyRoute(new URL('https://example.com/series'))).toMatchObject({
      kind: 'series-index',
      page: 1,
      indexing: 'index-follow',
      canonicalPath: '/series',
    });
    expect(classifyRoute(new URL('https://example.com/series/database-engineering'))).toMatchObject(
      {
        kind: 'series',
        slug: 'database-engineering',
        indexing: 'index-follow',
        canonicalPath: '/series/database-engineering',
      },
    );
  });

  it('consolidates filtered and tracking variants without indexing them', () => {
    expect(classifyRoute(new URL('https://example.com/blog?query=api&page=3'))).toMatchObject({
      kind: 'archive',
      indexing: 'noindex-follow',
      canonicalPath: '/blog',
      page: 3,
    });
    expect(
      classifyRoute(new URL(`https://example.com${articlePath}?utm_source=test`)),
    ).toMatchObject({
      kind: 'article',
      indexing: 'noindex-follow',
      canonicalPath: articlePath,
    });
    expect(classifyRoute(new URL('https://example.com/about?ref=footer'))).toMatchObject({
      kind: 'static',
      indexing: 'noindex-follow',
      canonicalPath: '/about',
    });
  });

  it('classifies /write as an indexable static page', () => {
    expect(classifyRoute(new URL('https://example.com/write'))).toMatchObject({
      kind: 'static',
      route: 'write',
      indexing: 'index-follow',
      canonicalPath: '/write',
    });
    expect(classifyRoute(new URL('https://example.com/write?ref=nav'))).toMatchObject({
      kind: 'static',
      indexing: 'noindex-follow',
      canonicalPath: '/write',
    });
  });

  it('classifies a coded author route', () => {
    expect(
      classifyRoute(new URL('https://example.com/authors/connor-tran-aa1K2Lroie?page=2')),
    ).toMatchObject({
      kind: 'author',
      form: 'code',
      id: '1',
      nameSlug: 'connor-tran',
      segment: 'connor-tran-aa1K2Lroie',
      search: '?page=2',
      page: 2,
      indexing: 'index-follow',
      canonicalPath: undefined,
    });
    expect(
      classifyRoute(new URL('https://example.com/authors/connor-tran-aa1K2Lroie?utm_source=x')),
    ).toMatchObject({ kind: 'author', indexing: 'noindex-follow' });
  });

  it('classifies legacy slug and numeric author routes', () => {
    expect(classifyRoute(new URL('https://example.com/authors/connor-tran'))).toMatchObject({
      kind: 'author',
      form: 'legacy-slug',
      slug: 'connor-tran',
      segment: 'connor-tran',
    });
    expect(classifyRoute(new URL('https://example.com/authors/12/'))).toMatchObject({
      kind: 'author',
      form: 'legacy-id',
      id: '12',
      segment: '12',
    });
  });

  it('classifies an out-of-range numeric author id as not found and a decoding legacy slug as a slug', () => {
    expect(classifyRoute(new URL('https://example.com/authors/3000000000'))).toMatchObject({
      kind: 'not-found',
    });
    expect(classifyRoute(new URL('https://example.com/authors/peter-abrahamsen'))).toMatchObject({
      kind: 'author',
      form: 'legacy-slug',
      slug: 'peter-abrahamsen',
    });
  });

  it('rejects malformed author segments', () => {
    for (const pathname of [
      '/authors/Bad Slug',
      '/authors/Connor-Tran',
      '/authors/connor--tran',
      '/authors/a/b',
    ]) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'not-found',
      });
    }
    expect(classifyRoute(new URL('https://example.com/authors/connor-tran?page=0'))).toMatchObject({
      kind: 'not-found',
    });
  });

  it('marks private routes noindex and unknown or invalid routes missing', () => {
    for (const pathname of [
      '/login',
      '/register',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
      '/oauth/authorize',
      '/blog-editor',
      '/series/manage',
      '/series/manage/',
      '/admin/access',
      '/profile/connor',
      '/analytics',
      '/analytics/blog/76',
    ]) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'private',
        indexing: 'noindex-nofollow',
      });
    }

    for (const pathname of ['/blog/abc', '/authors/Bad Slug', '/blog?page=0', '/unknown']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'not-found',
        indexing: 'noindex-nofollow',
      });
    }

    expect(classifyRoute(new URL('https://example.com/missing.png'))).toMatchObject({
      kind: 'asset',
      indexing: 'noindex-nofollow',
    });
    expect(classifyRoute(new URL('https://example.com/series?page=0'))).toMatchObject({
      kind: 'not-found',
    });
  });

  it('keeps resolved asset paths inside dist', () => {
    expect(getSafeAssetPath('/tmp/dist', '/assets/app.js')).toBe('/tmp/dist/assets/app.js');
    expect(getSafeAssetPath('/tmp/dist', '/../secret')).toBeUndefined();
    expect(getSafeAssetPath('/tmp/dist', '/%2e%2e/secret')).toBeUndefined();
  });
});

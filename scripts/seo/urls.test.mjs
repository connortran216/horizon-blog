import { describe, expect, it } from 'vitest';
import { createSeoConfig } from './config.mjs';
import {
  AUTHOR_PAGE_SIZE,
  BLOG_PAGE_SIZE,
  classifyRoute,
  firstForwardedValue,
  getRequestOrigin,
  getSafeAssetPath,
  resolvePublicTagKey,
  slugify,
  toCanonicalUrl,
  toPublicPostPath,
  toPublicTagPath,
} from './urls.mjs';

const articlePath = toPublicPostPath(76);

describe('gateway page sizes', () => {
  it('are pinned, because the listing pages and the sitemap both paginate by them', () => {
    expect(BLOG_PAGE_SIZE).toBe(9);
    expect(AUTHOR_PAGE_SIZE).toBe(6);
  });
});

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

  it('keeps / canonical with feed=for-you', () => {
    for (const query of ['feed=for-you', 'feed=following', 'feed=']) {
      expect(classifyRoute(new URL(`https://example.com/?${query}`))).toMatchObject({
        kind: 'home',
        indexing: 'noindex-follow',
        canonicalPath: '/',
      });
    }
  });

  it('keeps /blog canonical with feed=following', () => {
    for (const query of ['feed=following', 'feed=for-you&page=2', 'feed=following&topic=ai']) {
      expect(classifyRoute(new URL(`https://example.com/blog?${query}`))).toMatchObject({
        kind: 'archive',
        indexing: 'noindex-follow',
        canonicalPath: '/blog',
      });
    }
  });

  it('consolidates filtered and tracking variants without indexing them', () => {
    expect(classifyRoute(new URL('https://example.com/blog?query=api&page=3'))).toMatchObject({
      kind: 'archive',
      indexing: 'noindex-follow',
      canonicalPath: '/blog',
      page: 3,
    });
    for (const query of ['topic=engineering', 'language=vi&sort=most_read']) {
      expect(classifyRoute(new URL(`https://example.com/blog?${query}`))).toMatchObject({
        kind: 'archive',
        indexing: 'noindex-follow',
        canonicalPath: '/blog',
      });
    }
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

  it('classifies a tag page and its pages', () => {
    expect(classifyRoute(new URL('https://example.com/tags/react'))).toEqual({
      kind: 'tag',
      tag: 'react',
      page: 1,
      indexing: 'index-follow',
      canonicalPath: '/tags/react',
    });
    expect(classifyRoute(new URL('https://example.com/tags/react/?page=2'))).toMatchObject({
      kind: 'tag',
      tag: 'react',
      page: 2,
      indexing: 'index-follow',
      canonicalPath: '/tags/react?page=2',
    });
  });

  it('classifies a tag that needs encoding by its decoded name', () => {
    for (const tag of ['khoa-học-máy-tính', 'c++', 'c#', 'a/b', '100%', '%41', 'a-b', 'q?x=1']) {
      expect(classifyRoute(new URL(`https://example.com${toPublicTagPath(tag)}?page=3`))).toMatchObject({
        kind: 'tag',
        tag,
        page: 3,
        canonicalPath: `${toPublicTagPath(tag)}?page=3`,
      });
    }
  });

  it('classifies the canonical path of every key resolvePublicTagKey accepts back as that key', () => {
    const awkward = [
      'react', 'React', 'a b', '  a  b  ', 'c++', 'c#', 'a/b', 'a\\b', '100%', '%41', '%2F', '%',
      'q?x=1', 'a&b=c', 'a=b', ':', '@', 'a;b', '~', '*', 'it\u0027s', '\u0022quoted\u0022', '<b>', '.', '..',
      '...', '.a', 'a.', '\u200b', 'a\u200bb', 'khoa-h\u1ecdc', 'khoa-ho\u0323\u0302c', '\u0130stanbul',
      '\u00df', '\ufb01', '\u1e9e', '\ud83d\ude00', 'a\u0000b', 'a\tb', 'a\u00a0b', '\u3000a\u3000',
      '\u0301', 'e\u0301', 'a'.repeat(50), 'a'.repeat(51), '\u1ec7'.repeat(50),
      `a${'\u200b'.repeat(60)}b`, 'a b '.repeat(15), 'a,b', ',', '-', '--', ' - ',
    ];
    let accepted = 0;
    for (const name of awkward) {
      const key = resolvePublicTagKey(name);
      if (key === undefined) continue;
      accepted += 1;
      expect(
        classifyRoute(new URL(`https://example.com${toPublicTagPath(key)}`)),
        JSON.stringify(name),
      ).toMatchObject({ kind: 'tag', tag: key });
    }
    expect(accepted).toBeGreaterThan(20);
  });

  it('canonicalises a differently encoded spelling of the same tag', () => {
    expect(classifyRoute(new URL('https://example.com/tags/%72eact'))).toMatchObject({
      tag: 'react',
      canonicalPath: '/tags/react',
    });
    expect(classifyRoute(new URL('https://example.com/tags/c%2b%2b'))).toMatchObject({
      tag: 'c++',
      canonicalPath: '/tags/c%2B%2B',
    });
  });

  it('redirects a tag spelled differently from its key to the key, keeping the query', () => {
    const redirect = (path) => classifyRoute(new URL(`https://example.com${path}`));

    expect(redirect('/tags/React')).toEqual({
      kind: 'tag-redirect',
      indexing: 'noindex-nofollow',
      canonicalPath: '/tags/react',
    });
    expect(redirect('/tags/a%20b?page=2')).toMatchObject({
      kind: 'tag-redirect',
      canonicalPath: '/tags/a-b?page=2',
    });
    expect(redirect('/tags/%20react%20')).toMatchObject({ canonicalPath: '/tags/react' });
    expect(redirect('/tags/React?page=0')).toMatchObject({ kind: 'not-found' });
  });

  it('builds the redirect from the key, so it cannot leave the site', () => {
    for (const path of ['/tags/%2F%2FEvil.com', '/tags/%5C%5CEvil.com', '/tags/%2F%2Fevil.com%20x']) {
      const { kind, canonicalPath } = classifyRoute(new URL(`https://example.com${path}`));
      expect(kind).toBe('tag-redirect');
      expect(canonicalPath).toMatch(/^\/tags\/[A-Za-z0-9%.\-_]+$/);
      expect(canonicalPath).not.toContain('//');
      expect(canonicalPath).not.toContain('\\');
    }
  });

  it('is not found for a tag with a comma, no key, or more than 50 characters', () => {
    for (const path of [
      '/tags/react%2Cgo',
      '/tags/%2C',
      '/tags/%E2%80%8B',
      `/tags/${'a'.repeat(51)}`,
      `/tags/${'%E1%BB%87'.repeat(51)}`,
    ]) {
      expect(classifyRoute(new URL(`https://example.com${path}`))).toMatchObject({
        kind: 'not-found',
        indexing: 'noindex-nofollow',
      });
    }
    expect(classifyRoute(new URL(`https://example.com/tags/${'a'.repeat(50)}`))).toMatchObject({
      kind: 'tag',
    });
  });

  it('noindexes tag pages with extra query', () => {
    expect(classifyRoute(new URL('https://example.com/tags/react?utm_source=x'))).toMatchObject({
      kind: 'tag',
      indexing: 'noindex-follow',
      canonicalPath: '/tags/react',
    });
    expect(classifyRoute(new URL('https://example.com/tags/react?page=2&q=x'))).toMatchObject({
      kind: 'tag',
      indexing: 'noindex-follow',
      canonicalPath: '/tags/react',
    });
  });

  it('rejects an invalid tag page number', () => {
    for (const search of ['?page=0', '?page=abc', '?page=1&page=2', '?page=-1']) {
      expect(classifyRoute(new URL(`https://example.com/tags/react${search}`))).toMatchObject({
        kind: 'not-found',
      });
    }
  });

  it('treats a malformed percent sequence in a tag URL as not found, not a crash', () => {
    for (const pathname of ['/tags/100%', '/tags/%E0%A4%A', '/tags/%ZZ', '/tags/a%2']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'not-found',
        indexing: 'noindex-nofollow',
      });
    }
  });

  it('does not classify empty, nested or NUL tag paths as tag pages', () => {
    for (const pathname of ['/tags', '/tags/', '/tags/a/b', '/tags/%20', '/tags/a%00b']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'not-found',
      });
    }
  });

  it('treats /notifications as private and noindex-nofollow', () => {
    expect(classifyRoute(new URL('https://example.com/notifications'))).toEqual({
      kind: 'private',
      indexing: 'noindex-nofollow',
      canonicalPath: undefined,
    });
  });

  it('treats /notifications/ the same', () => {
    expect(classifyRoute(new URL('https://example.com/notifications/'))).toMatchObject({
      kind: 'private',
      indexing: 'noindex-nofollow',
    });
  });

  it('treats /profile/{name}/ai-agents as private and noindex-nofollow', () => {
    for (const pathname of ['/profile/connor/ai-agents', '/profile/connor/ai-agents/']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'private',
        indexing: 'noindex-nofollow',
      });
    }
  });

  it('treats /blog-editor/published as private and noindex-nofollow', () => {
    for (const pathname of ['/blog-editor/published', '/blog-editor/published/']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'private',
        indexing: 'noindex-nofollow',
      });
    }
  });

  it('treats /blog-editor/import as private and noindex-nofollow', () => {
    for (const pathname of ['/blog-editor/import', '/blog-editor/import/']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'private',
        indexing: 'noindex-nofollow',
        canonicalPath: undefined,
      });
    }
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
      '/admin/topics',
      '/admin/anything',
      '/admin/anything/nested/',
      '/admin',
      '/profile/connor',
      '/analytics',
      '/analytics/blog/76',
    ]) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`))).toMatchObject({
        kind: 'private',
        indexing: 'noindex-nofollow',
      });
    }

    // Only `/admin` itself and paths under `/admin/` are private; look-alikes are not.
    for (const pathname of ['/administer', '/admin-tools', '/tags/admin']) {
      expect(classifyRoute(new URL(`https://example.com${pathname}`)).kind).not.toBe('private');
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

describe('SEO URL policy for topic pages', () => {
  const at = (path) => classifyRoute(new URL(`https://example.com${path}`));

  it('classifies a topic page and its pages', () => {
    expect(at('/topics/engineering')).toEqual({
      kind: 'topic',
      slug: 'engineering',
      page: 1,
      indexing: 'index-follow',
      canonicalPath: '/topics/engineering',
    });
    expect(at('/topics/engineering?page=2')).toMatchObject({
      kind: 'topic',
      slug: 'engineering',
      page: 2,
      indexing: 'index-follow',
      canonicalPath: '/topics/engineering?page=2',
    });
    expect(at('/topics/web-3')).toMatchObject({ kind: 'topic', slug: 'web-3' });
  });

  it('redirects a non-canonical spelling to the slug, keeping the query', () => {
    expect(at('/topics/Engineering')).toEqual({
      kind: 'topic-redirect',
      indexing: 'noindex-nofollow',
      canonicalPath: '/topics/engineering',
    });
    expect(at('/topics/ENGINEERING?page=2')).toMatchObject({
      kind: 'topic-redirect',
      canonicalPath: '/topics/engineering?page=2',
    });
    expect(at('/topics/engineering/')).toMatchObject({
      kind: 'topic-redirect',
      canonicalPath: '/topics/engineering',
    });
    expect(at('/topics/%65ngineering')).toMatchObject({
      kind: 'topic-redirect',
      canonicalPath: '/topics/engineering',
    });
    expect(at('/topics/Engineering?page=0')).toMatchObject({ kind: 'not-found' });
  });

  it('builds every redirect from the slug, so it cannot leave the site', () => {
    for (const path of ['/topics/Engineering', '/topics/ENGINEERING/', '/topics/%45ngineering?utm_source=x']) {
      const { kind, canonicalPath } = at(path);
      expect(kind).toBe('topic-redirect');
      expect(canonicalPath).toMatch(/^\/topics\/engineering(\?[a-z0-9_=&]+)?$/);
    }
  });

  it('is not found for anything that is not a slug, and for CR, LF and slashes', () => {
    for (const path of [
      '/topics/a%20b',
      '/topics/a b',
      '/topics/%2F%2Fevil.com',
      '/topics//evil.com',
      '/topics/%5C%5Cevil.com',
      '/topics/\\\\evil.com',
      '/topics/a%0D%0Ab',
      '/topics/a%0Ab',
      '/topics/a%00b',
      '/topics/a--b',
      '/topics/-a',
      '/topics/100%',
      '/topics/%ZZ',
      '/topics/a%2Fb',
      '/topics/a/b',
      '/topics/%252F',
      '/topics/caf%C3%A9',
      '/topics',
      '/topics/',
      `/topics/${'a'.repeat(65)}`,
    ]) {
      // A path with a file extension is the existing `asset` kind (served from dist or
      // 404); either way it is neither a topic nor a redirect, and it asks no backend.
      const route = at(path);
      expect(['not-found', 'asset'], path).toContain(route.kind);
      expect(route.indexing).toBe('noindex-nofollow');
      expect(route.canonicalPath).toBeUndefined();
    }
    expect(at(`/topics/${'a'.repeat(64)}`)).toMatchObject({ kind: 'topic' });
  });

  it('noindexes topic pages with extra query', () => {
    expect(at('/topics/engineering?utm_source=x')).toMatchObject({
      kind: 'topic',
      indexing: 'noindex-follow',
      canonicalPath: '/topics/engineering',
    });
    expect(at('/topics/engineering?page=2&q=x')).toMatchObject({
      kind: 'topic',
      indexing: 'noindex-follow',
      canonicalPath: '/topics/engineering',
    });
  });

  it('rejects an invalid topic page number', () => {
    for (const search of ['?page=0', '?page=abc', '?page=1&page=2', '?page=-1']) {
      expect(at(`/topics/engineering${search}`)).toMatchObject({ kind: 'not-found' });
    }
  });
});

describe('feed language policy', () => {
  const feed = (search) => classifyRoute(new URL(`https://example.com/feed.xml${search}`));

  it('classifies /feed.xml?lang=vi and en as language feeds', () => {
    expect(feed('?lang=vi')).toMatchObject({
      kind: 'feed',
      language: 'vi',
      indexing: 'noindex-nofollow',
    });
    expect(feed('?lang=en')).toMatchObject({ kind: 'feed', language: 'en' });
  });

  it('is not found for an unknown, uppercase, empty or repeated lang', () => {
    for (const search of [
      '?lang=fr',
      '?lang=EN',
      '?lang=',
      '?lang=undefined',
      '?lang=null',
      '?lang=en&lang=vi',
      '?lang=en&lang=en',
      '?lang=%3Cscript%3E',
      '?lang=en%20',
      '?lang=en,vi',
    ]) {
      const route = feed(search);
      expect(route.kind, search).toBe('not-found');
      expect(route.language, search).toBeUndefined();
    }
  });

  it('keeps /feed.xml without lang as the full feed and ignores other parameters', () => {
    expect(feed('')).toMatchObject({ kind: 'feed', language: undefined });
    expect(feed('?utm_source=x')).toMatchObject({ kind: 'feed', language: undefined });
    expect(feed('?page=2')).toMatchObject({ kind: 'feed', language: undefined });
  });
});

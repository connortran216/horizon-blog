import { describe, expect, it } from 'vitest';
import { createSeoConfig } from './config.mjs';
import {
  createArticleSchemas,
  createAuthorSchemas,
  createPageMetadata,
  createSiteSchemas,
  createTagSchemas,
  createTopicSchemas,
  renderHead,
  serializeJsonLd,
} from './metadata.mjs';
import { toPublicPostPath } from './urls.mjs';

const config = createSeoConfig({});
const origin = config.siteUrl;
const articlePath = toPublicPostPath(76);

describe('SEO metadata', () => {
  it('renders one escaped canonical and complete social metadata', () => {
    const metadata = createPageMetadata({
      config,
      origin,
      canonicalPath: articlePath,
      indexing: 'index-follow',
      title: 'API <Performance> & "Safety"',
      description: 'Measure <first> & optimize "second".',
      type: 'article',
      imageUrl: `${origin}/seo/post-image/76`,
      publishedTime: '2026-05-31T15:35:12.405931Z',
      modifiedTime: '2026-05-31T15:57:35.464126Z',
      author: 'Connor Tran',
      tags: ['api', 'reliability'],
      jsonLd: [{ '@context': 'https://schema.org', '@type': 'BlogPosting' }],
    });

    const head = renderHead(metadata);

    expect(head.match(/data-horizon-seo="true"/g)?.length).toBeGreaterThan(10);
    expect(head.match(/rel="canonical"/g)).toHaveLength(1);
    expect(head).toContain(
      `rel="canonical" href="https://blog.connortran.io.vn${articlePath}"`,
    );
    expect(head).toContain('API &lt;Performance&gt; &amp; &quot;Safety&quot; | Horizon');
    expect(head).toContain('content="index,follow,max-image-preview:large"');
    expect(head).toContain('property="og:type" content="article"');
    expect(head).toContain('property="og:site_name" content="Horizon"');
    expect(head).toContain('name="twitter:card" content="summary_large_image"');
    expect(head).toContain('content="https://blog.connortran.io.vn/seo/post-image/76"');
    expect(head).toContain(
      'property="og:image:alt" content="API &lt;Performance&gt; &amp; &quot;Safety&quot;"',
    );
    expect(head).toContain(
      'name="twitter:image:alt" content="API &lt;Performance&gt; &amp; &quot;Safety&quot;"',
    );
    expect(head).not.toContain('X-Amz-');
    expect(head).toContain('property="article:tag" content="api"');
    expect(head).toContain('type="application/rss+xml"');
  });

  it('serializes JSON-LD without allowing script termination', () => {
    const serialized = serializeJsonLd({
      '@context': 'https://schema.org',
      name: '</script><script>alert("x")</script>\u2028',
    });

    expect(serialized).not.toContain('</script>');
    expect(serialized).not.toContain('<script>');
    expect(serialized).not.toContain('\u2028');
    expect(JSON.parse(serialized)).toMatchObject({
      '@context': 'https://schema.org',
      name: '</script><script>alert("x")</script>\u2028',
    });
  });

  it('builds site, article, breadcrumb, person, and profile schemas from visible facts', () => {
    const siteSchemas = createSiteSchemas({ config, origin });
    const articleSchemas = createArticleSchemas({
      config,
      origin,
      post: {
        id: 76,
        title: 'Measure APIs',
        description: 'A practical guide.',
        createdAt: '2026-05-31T15:35:12.405931Z',
        updatedAt: '2026-05-31T15:57:35.464126Z',
        hasImage: true,
        author: { name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
        tags: ['api'],
      },
    });
    const authorSchemas = createAuthorSchemas({
      config,
      origin,
      author: {
        id: 1,
        name: 'Connor Tran',
        slug: 'connor-tran',
        path: '/authors/connor-tran-aa1K2Lroie',
        bio: 'Backend engineer and writer.',
        total: 1,
        posts: [
          {
            id: 76,
            title: 'Measure APIs',
            createdAt: '2026-05-31T15:35:12.405931Z',
          },
        ],
      },
    });

    expect(siteSchemas.map((schema) => schema['@type'])).toEqual(['WebSite', 'Person']);
    expect(siteSchemas[1]).toMatchObject({
      '@id': 'https://blog.connortran.io.vn/authors/connor-tran-aa1K2Lroie#person',
      name: 'Connor Tran',
      alternateName: 'Tran Tuan Canh',
      image: 'https://minio.connortran.io.vn/horizon-blog-public-bucket/connortran-avatar.jpg',
      sameAs: [
        'https://github.com/connortran216',
        'https://www.linkedin.com/in/c%E1%BA%A3nh-tr%E1%BA%A7n-tu%E1%BA%A5n-b57564162/',
      ],
    });
    expect(articleSchemas.map((schema) => schema['@type'])).toEqual([
      'BlogPosting',
      'BreadcrumbList',
    ]);
    expect(articleSchemas[0]).toMatchObject({
      headline: 'Measure APIs',
      url: `https://blog.connortran.io.vn${articlePath}`,
      image: 'https://blog.connortran.io.vn/seo/post-image/76',
      author: {
        '@type': 'Person',
        '@id': 'https://blog.connortran.io.vn/authors/connor-tran-aa1K2Lroie#person',
        name: 'Connor Tran',
        url: 'https://blog.connortran.io.vn/authors/connor-tran-aa1K2Lroie',
      },
      publisher: {
        '@type': 'Person',
        '@id': 'https://blog.connortran.io.vn/authors/connor-tran-aa1K2Lroie#person',
        name: 'Connor Tran',
        url: 'https://blog.connortran.io.vn/authors/connor-tran-aa1K2Lroie',
        image:
          'https://minio.connortran.io.vn/horizon-blog-public-bucket/connortran-avatar.jpg',
      },
    });
    expect(authorSchemas[0]).toMatchObject({
      '@type': 'ProfilePage',
      mainEntity: {
        '@type': 'Person',
        name: 'Connor Tran',
        identifier: '1',
        image:
          'https://minio.connortran.io.vn/horizon-blog-public-bucket/connortran-avatar.jpg',
        agentInteractionStatistic: {
          '@type': 'InteractionCounter',
          interactionType: 'https://schema.org/WriteAction',
          userInteractionCount: 1,
        },
      },
      hasPart: [
        {
          '@type': 'Article',
          headline: 'Measure APIs',
          url: `https://blog.connortran.io.vn${articlePath}`,
          datePublished: '2026-05-31T15:35:12.405931Z',
        },
      ],
    });
  });

  it('omits article structured image when the post has no representative image', () => {
    const [article] = createArticleSchemas({
      config,
      origin,
      post: {
        id: 77,
        title: 'Text-only article',
        description: 'No image in this article.',
        createdAt: '2026-06-01T00:00:00Z',
        updatedAt: '2026-06-01T00:00:00Z',
        hasImage: false,
        author: { name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
        tags: [],
      },
    });

    expect(article).not.toHaveProperty('image');
  });

  it('uses the override for the canonical link and keeps og:url on the site', () => {
    const original = 'https://dev.to/me/original-post';
    const head = renderHead(
      createPageMetadata({
        config,
        origin,
        canonicalPath: articlePath,
        canonicalOverride: original,
        indexing: 'index-follow',
        title: 'Imported',
        description: 'Description.',
        type: 'article',
      }),
    );

    expect(head.match(/rel="canonical"/g)).toHaveLength(1);
    expect(head).toContain(`rel="canonical" href="${original}"`);
    expect(head).toContain(`property="og:url" content="${origin}${articlePath}"`);
    expect(head).not.toContain(`rel="canonical" href="${origin}`);
  });

  it('escapes quotes in the canonical override', () => {
    const head = renderHead(
      createPageMetadata({
        config,
        origin,
        canonicalPath: articlePath,
        canonicalOverride: 'https://dev.to/a"><script>alert(1)</script>',
        indexing: 'index-follow',
        title: 'Imported',
        description: 'Description.',
        type: 'article',
      }),
    );

    expect(head).not.toContain('<script>alert(1)');
    expect(head).toContain('rel="canonical" href="https://dev.to/a&quot;&gt;&lt;script&gt;');
  });

  it('keeps the site canonical when there is no override', () => {
    const head = renderHead(
      createPageMetadata({
        config,
        origin,
        canonicalPath: articlePath,
        indexing: 'index-follow',
        title: 'Native',
        description: 'Description.',
        type: 'article',
      }),
    );

    expect(head).toContain(`rel="canonical" href="${origin}${articlePath}"`);
    expect(head).toContain(`property="og:url" content="${origin}${articlePath}"`);
  });

  it('omits canonical for private pages and emits strict noindex', () => {
    const head = renderHead(
      createPageMetadata({
        config,
        origin,
        indexing: 'noindex-nofollow',
        title: 'Sign in',
        description: 'Private account access.',
        type: 'website',
      }),
    );

    expect(head).not.toContain('rel="canonical"');
    expect(head).toContain('content="noindex,nofollow,noarchive"');
  });

  it('builds CollectionPage and BreadcrumbList for a tag', () => {
    const schemas = createTagSchemas({
      config,
      origin,
      tag: 'c++',
      total: 12,
      page: 2,
      posts: [
        { id: 76, title: 'Measure APIs', createdAt: '2026-05-31T15:35:12.405931Z' },
        { id: 77, title: 'Then optimise', createdAt: '2026-06-01T10:00:00Z' },
      ],
    });

    expect(schemas.map((schema) => schema['@type'])).toEqual([
      'WebSite',
      'Person',
      'CollectionPage',
      'BreadcrumbList',
    ]);

    const collection = schemas[2];
    expect(collection).toMatchObject({
      '@id': `${origin}/tags/c%2B%2B#collection`,
      url: `${origin}/tags/c%2B%2B`,
      name: '#c++',
      numberOfItems: 12,
      isPartOf: { '@id': `${origin}/blog#blog` },
    });
    expect(collection.hasPart).toEqual([
      expect.objectContaining({ headline: 'Measure APIs', url: `${origin}${articlePath}` }),
      expect.objectContaining({ headline: 'Then optimise' }),
    ]);

    expect(schemas[3].itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
      { '@type': 'ListItem', position: 3, name: '#c++', item: `${origin}/tags/c%2B%2B` },
    ]);
  });
});

describe('SEO topic metadata', () => {
  it('builds CollectionPage and BreadcrumbList for a topic', () => {
    const schemas = createTopicSchemas({
      config,
      origin,
      topic: { slug: 'engineering', name: 'Engineering', description: 'How software gets built.' },
      total: 12,
      posts: [{ id: 76, title: 'Measure APIs', createdAt: '2026-05-31T15:35:12.405931Z' }],
    });

    expect(schemas.map((schema) => schema['@type'])).toEqual([
      'WebSite',
      'Person',
      'CollectionPage',
      'BreadcrumbList',
    ]);
    expect(schemas[2]).toMatchObject({
      '@id': `${origin}/topics/engineering#collection`,
      url: `${origin}/topics/engineering`,
      name: 'Engineering',
      description: 'How software gets built.',
      numberOfItems: 12,
      hasPart: [{ headline: 'Measure APIs', url: `${origin}${articlePath}` }],
    });
    expect(schemas[3].itemListElement.map((item) => item.name)).toEqual([
      'Home',
      'Blog',
      'Engineering',
    ]);
    expect(schemas[3].itemListElement[2].item).toBe(`${origin}/topics/engineering`);
  });

  it('falls back to a plain description and escapes markup in the serialized data', () => {
    const schemas = createTopicSchemas({
      config,
      origin,
      topic: { slug: 'ai', name: '</script><script>x()</script>', description: '' },
      total: 0,
    });

    expect(schemas[2].description).toBe(
      `Blogs about </script><script>x()</script> on ${config.siteName}.`,
    );
    expect(serializeJsonLd(schemas)).not.toContain('</script>');
  });
});

describe('SEO metadata by language', () => {
  const articlePost = (overrides = {}) => ({
    id: 76,
    title: 'Measure APIs',
    description: 'A practical guide.',
    createdAt: '2026-05-31T15:35:12.405931Z',
    updatedAt: '2026-05-31T15:57:35.464126Z',
    hasImage: false,
    author: { name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
    tags: [],
    ...overrides,
  });
  const headFor = (input = {}) =>
    renderHead(
      createPageMetadata({
        config,
        origin,
        canonicalPath: articlePath,
        indexing: 'index-follow',
        title: 'Title',
        description: 'Description.',
        type: 'article',
        ...input,
      }),
    );

  it('declares og:locale vi_VN for a Vietnamese article', () => {
    const head = headFor({ locale: 'vi_VN' });

    expect(head).toContain('property="og:locale" content="vi_VN"');
    expect(head).not.toContain('content="en_US"');
    expect(head.match(/property="og:locale"/g)).toHaveLength(1);
  });

  it('keeps en_US for an article with no language', () => {
    expect(headFor()).toContain('property="og:locale" content="en_US"');
    expect(headFor({ locale: undefined })).toContain('property="og:locale" content="en_US"');
    expect(headFor({ locale: 'en_US' })).toContain('property="og:locale" content="en_US"');
  });

  it('sets inLanguage from the post and omits it when unknown', () => {
    const [vi] = createArticleSchemas({ config, origin, post: articlePost({ language: 'vi' }) });
    const [en] = createArticleSchemas({ config, origin, post: articlePost({ language: 'en' }) });
    const [none] = createArticleSchemas({ config, origin, post: articlePost({ language: null }) });
    const [missing] = createArticleSchemas({ config, origin, post: articlePost() });

    expect(vi.inLanguage).toBe('vi');
    expect(en.inLanguage).toBe('en');
    for (const schema of [none, missing]) {
      expect('inLanguage' in schema).toBe(false);
      expect(serializeJsonLd(schema)).not.toContain('inLanguage');
      expect(serializeJsonLd(schema)).not.toMatch(/null|unknown/);
    }
  });

  it('keeps the site language on the schemas that are not articles', () => {
    const [website] = createSiteSchemas({ config, origin });

    expect(website.inLanguage).toBe('en');
  });

  it('links both language feeds with hreflang', () => {
    const head = headFor({ type: 'website' });

    expect(head).toContain(
      `<link data-horizon-seo="true" rel="alternate" type="application/rss+xml" hreflang="en" title="Horizon RSS Feed - English" href="${origin}/feed.xml?lang=en" />`,
    );
    expect(head).toContain(
      `<link data-horizon-seo="true" rel="alternate" type="application/rss+xml" hreflang="vi" title="Horizon RSS Feed - Vietnamese" href="${origin}/feed.xml?lang=vi" />`,
    );
    // After the site feed link, which is unchanged.
    expect(head.indexOf(`title="Horizon RSS Feed" href="${origin}/feed.xml"`)).toBeGreaterThan(-1);
    expect(head.indexOf('hreflang="en"')).toBeGreaterThan(
      head.indexOf(`title="Horizon RSS Feed" href="${origin}/feed.xml"`),
    );
  });
});

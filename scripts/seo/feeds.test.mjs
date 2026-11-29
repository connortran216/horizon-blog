import { describe, expect, it } from 'vitest';
import { createSeoConfig } from './config.mjs';
import { renderRobots, renderRss, renderSitemap } from './feeds.mjs';
import {
  AUTHOR_PAGE_SIZE,
  BLOG_PAGE_SIZE,
  TAG_SITEMAP_MIN_POSTS,
  TOPIC_SITEMAP_MIN_POSTS,
  toPublicPostPath,
  toPublicTagPath,
} from './urls.mjs';

const config = createSeoConfig({});
const origin = config.siteUrl;
const posts = [
  {
    id: 2,
    title: 'New <Post>',
    contentMarkdown: 'New & useful writing.\n\n![cover](media://37)',
    hasImage: true,
    createdAt: '2026-06-10T10:00:00Z',
    updatedAt: '2026-06-11T10:00:00Z',
    status: 'published',
    author: { id: 1, name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
    tags: ['api', 'reliability'],
  },
  {
    id: 1,
    title: 'Older Post',
    contentMarkdown: 'Older writing.',
    hasImage: false,
    createdAt: '2026-05-01T10:00:00Z',
    updatedAt: '2026-05-01T10:00:00Z',
    status: 'published',
    author: { id: 1, name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
    tags: [],
  },
];
const series = [
  {
    id: 9,
    slug: 'database-engineering',
    title: 'Database Engineering',
    updatedAt: '2026-06-12T10:00:00Z',
  },
];

describe('SEO discovery documents', () => {
  it('renders crawler policy as plain directives with one sitemap', () => {
    const robots = renderRobots(origin);

    expect(robots).toBe(`User-agent: *
Allow: /

Sitemap: https://blog.connortran.io.vn/sitemap.xml
`);
    expect(robots).not.toContain('<html');
  });

  it('renders unique canonical public URLs and article modification dates in sitemap XML', () => {
    const sitemap = renderSitemap({ origin, posts, series });

    expect(sitemap).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(sitemap).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    for (const path of ['/', '/blog', '/about', '/cv', '/contact', '/write', '/authors/connor-tran-aa1K2Lroie']) {
      expect(sitemap).toContain(`<loc>${origin}${path}</loc>`);
    }
    expect(sitemap).toContain(`<loc>${origin}${toPublicPostPath(2)}</loc>`);
    expect(sitemap).toContain(`<loc>${origin}${toPublicPostPath(1)}</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/series</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/series/database-engineering</loc>`);
    expect(sitemap).toContain('<lastmod>2026-06-11T10:00:00.000Z</lastmod>');
    expect(sitemap).toContain(
      '<image:loc>https://blog.connortran.io.vn/seo/post-image/2</image:loc>',
    );
    expect(sitemap).not.toContain('<image:title>');
    expect(sitemap).not.toContain('/seo/post-image/1');
    expect(sitemap).not.toContain('/login');
    expect(sitemap).not.toMatch(/<loc>[^<]*(?:utm_|q=|tags=)/);
    expect(sitemap).not.toContain('<!doctype html>');
  });

  it('includes every canonical archive and author pagination page', () => {
    const paginatedPosts = Array.from({ length: 19 }, (_, index) => ({
      ...posts[0],
      id: index + 1,
      updatedAt:
        index === 0
          ? '2026-06-30T10:00:00Z'
          : `2026-06-${String((index % 9) + 1).padStart(2, '0')}T10:00:00Z`,
      author:
        index < 13
          ? { id: 1, name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' }
          : { id: 2, name: 'Ada Lovelace', slug: 'ada-lovelace', path: '/authors/ada-lovelace-aKEBcbbuWx' },
    }));

    const sitemap = renderSitemap({ origin, posts: paginatedPosts });

    expect(sitemap).toContain(`<loc>${origin}/blog?page=2</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/blog?page=3</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/authors/connor-tran-aa1K2Lroie?page=2</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/authors/connor-tran-aa1K2Lroie?page=3</loc>`);
    expect(sitemap).not.toContain(`${origin}/authors/ada-lovelace-aKEBcbbuWx?page=2`);
    expect(sitemap).toContain(
      `<loc>${origin}/blog?page=2</loc>\n    <lastmod>2026-06-30T10:00:00.000Z</lastmod>`,
    );
    expect(sitemap).toContain(
      `<loc>${origin}/authors/connor-tran-aa1K2Lroie?page=3</loc>\n    <lastmod>2026-06-30T10:00:00.000Z</lastmod>`,
    );
  });

  it('paginates an author by the page size the gateway serves', () => {
    const authored = (count) =>
      Array.from({ length: count }, (_, index) => ({ ...posts[0], id: index + 1, tags: [] }));
    const authorPath = '/authors/connor-tran-aa1K2Lroie';

    const exactlyOnePage = renderSitemap({ origin, posts: authored(AUTHOR_PAGE_SIZE) });
    const oneOver = renderSitemap({ origin, posts: authored(AUTHOR_PAGE_SIZE + 1) });

    expect(exactlyOnePage).not.toContain(`${origin}${authorPath}?page=2`);
    expect(oneOver).toContain(`<loc>${origin}${authorPath}?page=2</loc>`);
    expect(oneOver).not.toContain(`${origin}${authorPath}?page=3`);
  });

  it('lists only tags with at least 3 published posts', () => {
    const tagged = (id, tags, overrides = {}) => ({ ...posts[0], id, tags, ...overrides });
    const sitemap = renderSitemap({
      origin,
      posts: [
        tagged(1, ['api', 'rare', 'c++']),
        tagged(2, ['api', 'rare', 'c++']),
        tagged(3, ['api', 'khoa-học', 'c++']),
        // Drafts never count, and a tag repeated inside one post counts once.
        tagged(4, ['rare', 'khoa-học'], { status: 'draft' }),
        tagged(5, ['khoa-học', 'khoa-học', 'khoa-học']),
      ],
    });

    expect(TAG_SITEMAP_MIN_POSTS).toBe(3);
    expect(sitemap).toContain(`<loc>${origin}/tags/api</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/tags/c%2B%2B</loc>`);
    expect(sitemap).not.toContain(`${origin}/tags/rare`);
    expect(sitemap).not.toContain(`${origin}${toPublicTagPath('khoa-học')}`);
  });

  it('counts spellings of one tag as one tag, listed under its key', () => {
    const tagged = (id, tags) => ({ ...posts[0], id, tags });
    const sitemap = renderSitemap({
      origin,
      posts: [
        tagged(1, ['react']),
        tagged(2, ['react']),
        tagged(3, ['React']),
        tagged(4, ['A B', 'a  b']),
        tagged(5, [' a b ']),
        tagged(6, ['a-b']),
        tagged(7, ['x,y', 'x,y']),
        tagged(8, ['x,y']),
        tagged(9, ['x,y']),
      ],
    });

    expect(sitemap).toContain(`<loc>${origin}/tags/react</loc>`);
    expect(sitemap).not.toContain('/tags/React');
    expect(sitemap).toContain(`<loc>${origin}/tags/a-b</loc>`);
    expect(sitemap).not.toContain('/tags/a%20b');
    // A tag the gateway would 404 is not listed.
    expect(sitemap).not.toContain('x%2Cy');
  });

  it('lists a tag at exactly the threshold and not one post below', () => {
    const forTag = (count) =>
      renderSitemap({
        origin,
        posts: Array.from({ length: count }, (_, index) => ({
          ...posts[0],
          id: index + 1,
          tags: ['edge'],
        })),
      });

    expect(forTag(TAG_SITEMAP_MIN_POSTS - 1)).not.toContain('/tags/edge');
    expect(forTag(TAG_SITEMAP_MIN_POSTS)).toContain(`<loc>${origin}/tags/edge</loc>`);
  });

  it('paginates a large tag like /blog', () => {
    const sitemap = renderSitemap({
      origin,
      posts: Array.from({ length: BLOG_PAGE_SIZE * 2 + 1 }, (_, index) => ({
        ...posts[0],
        id: index + 1,
        tags: ['big'],
      })),
    });

    expect(sitemap).toContain(`<loc>${origin}/tags/big</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/tags/big?page=2</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/tags/big?page=3</loc>`);
    expect(sitemap).not.toContain(`${origin}/tags/big?page=4`);
  });

  it('escapes a tag URL in sitemap XML', () => {
    const sitemap = renderSitemap({
      origin,
      posts: Array.from({ length: 3 }, (_, index) => ({
        ...posts[0],
        id: index + 1,
        tags: ['a&b'],
      })),
    });

    expect(sitemap).toContain(`<loc>${origin}/tags/a%26b</loc>`);
  });

  it('lists same-name authors as two canonical author URLs', () => {
    const sameName = [
      { ...posts[0], id: 11, author: { ...posts[0].author, id: 1 } },
      {
        ...posts[0],
        id: 12,
        author: {
          id: 2,
          name: 'Connor Tran',
          slug: 'connor-tran',
          path: '/authors/connor-tran-aKEBcbbuWx',
        },
      },
    ];

    const sitemap = renderSitemap({ origin, posts: sameName });

    expect(sitemap).toContain(`<loc>${origin}/authors/connor-tran-aa1K2Lroie</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/authors/connor-tran-aKEBcbbuWx</loc>`);
    expect(sitemap).not.toContain(`<loc>${origin}/authors/connor-tran</loc>`);
  });

  it('renders newest-first RSS entries with stable canonical links and escaped text', () => {
    const rss = renderRss({ origin, posts, config });

    expect(rss).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain('xmlns:dc="http://purl.org/dc/elements/1.1/"');
    expect(rss.indexOf(toPublicPostPath(2))).toBeLessThan(rss.indexOf(toPublicPostPath(1)));
    expect(rss).toContain('<title>New &lt;Post&gt;</title>');
    expect(rss).toContain('<description>New &amp; useful writing.</description>');
    expect(rss).toContain(`<guid isPermaLink="true">${origin}${toPublicPostPath(2)}</guid>`);
    expect(rss).toContain('<dc:creator>Connor Tran</dc:creator>');
    expect(rss).not.toContain('<author>Connor Tran</author>');
    expect(rss).toContain('<category>api</category>');
    expect(rss).not.toContain('X-Amz-');
    expect(rss).not.toContain('/analytics');
  });
});

describe('SEO sitemap topics', () => {
  const topicPosts = (count, topic, offset = 0) =>
    Array.from({ length: count }, (_, index) => ({
      ...posts[0],
      id: 100 + offset + index,
      tags: [],
      topic,
    }));
  const engineering = { slug: 'engineering', name: 'Engineering' };
  const locations = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

  it('lists visible topics with at least one published post', () => {
    const sitemap = renderSitemap({
      origin,
      posts: [...topicPosts(1, engineering), ...topicPosts(2, { slug: 'ai', name: 'AI' }, 10)],
      topics: [
        { slug: 'engineering', name: 'Engineering', postCount: 1 },
        { slug: 'ai', name: 'AI', postCount: 2 },
      ],
    });

    expect(TOPIC_SITEMAP_MIN_POSTS).toBe(1);
    expect(locations(sitemap)).toContain(`${origin}/topics/engineering`);
    expect(locations(sitemap)).toContain(`${origin}/topics/ai`);
    // Sorted by slug, ahead of nothing else changing.
    expect(locations(sitemap).indexOf(`${origin}/topics/ai`)).toBeLessThan(
      locations(sitemap).indexOf(`${origin}/topics/engineering`),
    );
  });

  it('leaves out a topic that is not in the visible list', () => {
    // A hidden topic's posts still carry it, but the API never lists it.
    const sitemap = renderSitemap({
      origin,
      posts: [...topicPosts(3, engineering), ...topicPosts(3, { slug: 'secret', name: 'Secret' }, 10)],
      topics: [{ slug: 'engineering', name: 'Engineering', postCount: 3 }],
    });

    expect(sitemap).toContain(`${origin}/topics/engineering`);
    expect(sitemap).not.toContain('/topics/secret');
  });

  it('leaves out a visible topic with no published posts', () => {
    const draft = { ...topicPosts(1, { slug: 'ai', name: 'AI' })[0], status: 'draft' };
    const sitemap = renderSitemap({
      origin,
      posts: [...topicPosts(1, engineering), draft],
      topics: [
        { slug: 'engineering', name: 'Engineering', postCount: 1 },
        { slug: 'ai', name: 'AI', postCount: 0 },
        { slug: 'life', name: 'Life', postCount: 0 },
      ],
    });

    expect(sitemap).not.toContain('/topics/ai');
    expect(sitemap).not.toContain('/topics/life');
  });

  it('paginates a large topic like /blog', () => {
    const count = BLOG_PAGE_SIZE * 2 + 1;
    const sitemap = renderSitemap({
      origin,
      posts: topicPosts(count, engineering),
      topics: [{ slug: 'engineering', name: 'Engineering', postCount: count }],
    });
    const topicLocations = locations(sitemap).filter((loc) => loc.includes('/topics/'));

    expect(topicLocations).toEqual([
      `${origin}/topics/engineering`,
      `${origin}/topics/engineering?page=2`,
      `${origin}/topics/engineering?page=3`,
    ]);
  });

  it('renders no topic entry without a topic list or for posts with no topic', () => {
    const sitemap = renderSitemap({ origin, posts: topicPosts(2, null) });

    expect(sitemap).not.toContain('/topics/');
    expect(renderSitemap({ origin, posts: topicPosts(2, engineering) })).not.toContain('/topics/');
  });
});

describe('RSS by language', () => {
  const langPosts = [
    { ...posts[0], id: 12, title: 'Bai viet <moi>', language: 'vi' },
    { ...posts[0], id: 11, title: 'English post', language: 'en' },
    { ...posts[1], id: 10, title: 'Unclassified post', language: null },
    { ...posts[1], id: 9, title: 'Older Vietnamese', language: 'vi' },
  ];
  const itemTitles = (rss) => [...rss.matchAll(/<item>\s*<title>([^<]*)<\/title>/g)].map((m) => m[1]);

  it('renders a Vietnamese feed with only Vietnamese posts', () => {
    const rss = renderRss({ origin, posts: langPosts, config, language: 'vi' });

    expect(itemTitles(rss)).toEqual(['Bai viet &lt;moi&gt;', 'Older Vietnamese']);
  });

  it('drops posts of another or unknown language even if the backend sent them', () => {
    const english = renderRss({ origin, posts: langPosts, config, language: 'en' });

    expect(itemTitles(english)).toEqual(['English post']);
    expect(english).not.toContain('Unclassified post');
    expect(english).not.toContain('Bai viet');
    expect(english).not.toContain('Older Vietnamese');
  });

  it('falls back to the default feed for a language it does not know', () => {
    const base = renderRss({ origin, posts: langPosts, config });

    for (const language of ['fr', 'EN', '', null, 'constructor', '<b>']) {
      const rss = renderRss({ origin, posts: langPosts, config, language });

      expect(rss).toBe(base);
      expect(rss).not.toMatch(/undefined|null|constructor|&lt;b&gt;/);
    }
  });

  it('renders an empty language feed as a valid channel', () => {
    const rss = renderRss({ origin, posts: [langPosts[1]], config, language: 'vi' });

    expect(itemTitles(rss)).toEqual([]);
    expect(rss).toContain('<channel>');
    expect(rss).toContain('</channel>');
    expect(rss).toContain('<language>vi</language>');
    expect(rss).not.toContain('<item>');
    expect(rss).not.toContain('<lastBuildDate>');
  });

  it('declares the channel language, title and self link', () => {
    const vi = renderRss({ origin, posts: langPosts, config, language: 'vi' });
    const en = renderRss({ origin, posts: langPosts, config, language: 'en' });

    expect(vi).toContain('<title>Horizon Blog - Vietnamese</title>');
    expect(vi).toContain(`<description>${config.siteDescription} Vietnamese blogs only.</description>`);
    expect(vi).toContain('<language>vi</language>');
    expect(vi).toContain(`<atom:link href="${origin}/feed.xml?lang=vi" rel="self"`);
    expect(en).toContain('<title>Horizon Blog - English</title>');
    expect(en).toContain(`<description>${config.siteDescription} English blogs only.</description>`);
    expect(en).toContain('<language>en</language>');
    expect(en).toContain(`<atom:link href="${origin}/feed.xml?lang=en" rel="self"`);
  });

  it('adds dc:language to items with a known language, in every feed', () => {
    const full = renderRss({ origin, posts: langPosts, config });
    const items = full.split('<item>').slice(1);

    expect(items).toHaveLength(4);
    expect(items[0]).toContain('<dc:language>vi</dc:language>');
    expect(items[1]).toContain('<dc:language>en</dc:language>');
    expect(items[2]).not.toContain('dc:language');
    expect(items[3]).toContain('<dc:language>vi</dc:language>');
    expect(full).not.toMatch(/null|unknown|undefined/);
  });

  it('keeps the full feed channel unchanged and lists unclassified posts in it', () => {
    const full = renderRss({ origin, posts: langPosts, config });

    expect(full).toContain('<title>Horizon Blog</title>');
    expect(full).toContain(`<description>${config.siteDescription}</description>`);
    expect(full).toContain('<language>en</language>');
    expect(full).toContain(`<atom:link href="${origin}/feed.xml" rel="self"`);
    expect(itemTitles(full)).toContain('Unclassified post');
  });
});

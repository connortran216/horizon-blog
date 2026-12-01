import { describe, expect, it } from 'vitest';
import {
  injectDocument,
  renderArchive,
  renderArticle,
  renderAuthor,
  renderErrorPage,
  renderHome,
  renderPrivateShell,
  renderStaticPage,
  renderTag,
  renderTopic,
} from './render.mjs';
import { toPublicPostPath } from './urls.mjs';

const articlePath = toPublicPostPath(76);

const posts = [
  {
    id: 76,
    title: 'API <Performance>',
    description: 'Measure first.',
    contentMarkdown: '# Evidence\n\nMeasure **first**, then optimize.',
    createdAt: '2026-05-31T15:35:12.405931Z',
    updatedAt: '2026-05-31T15:57:35.464126Z',
    status: 'published',
    author: { id: 1, name: 'Connor Tran', slug: 'connor-tran', path: '/authors/connor-tran-aa1K2Lroie' },
    tags: ['api', 'system design'],
  },
];

describe('SEO semantic rendering', () => {
  it('renders home and archive with crawlable post and author links', () => {
    const home = renderHome({ posts });
    const archive = renderArchive({ posts, page: 1, total: 1, totalPages: 1 });

    for (const html of [home, archive]) {
      expect(html).toContain('<main data-seo-fallback="true">');
      expect(html).toContain(`href="${articlePath}"`);
      expect(html).toContain('href="/authors/connor-tran-aa1K2Lroie"');
      expect(html).toContain('API &lt;Performance&gt;');
      expect(html).not.toContain('<script>');
    }
    expect(home).toContain('<h1>Thoughtful writing for curious readers</h1>');
    expect(archive).toContain('<h1>Horizon Blog</h1>');
  });

  it('writes First published at with nofollow and the escaped host', () => {
    const html = renderArticle({ ...posts[0], originalUrl: 'https://www.dev.to/me/post?a=1&b="2"' });

    expect(html).toContain(
      '<p>First published at <a href="https://www.dev.to/me/post?a=1&amp;b=%222%22" rel="nofollow noopener noreferrer">dev.to</a>.</p>',
    );
    expect(html.indexOf('First published at')).toBeGreaterThan(html.indexOf('<h1>'));
    expect(html.indexOf('First published at')).toBeLessThan(html.indexOf('<div>'));
  });

  it('writes no source line for a missing or unsafe original address', () => {
    for (const originalUrl of [undefined, null, '', 'javascript:alert(1)', '/relative']) {
      expect(renderArticle({ ...posts[0], originalUrl }), String(originalUrl)).not.toContain(
        'First published at',
      );
    }
  });

  it('renders a full safe article representation with visible facts', () => {
    const html = renderArticle(posts[0]);

    expect(html).toContain('<article>');
    expect(html).toContain('<h1>API &lt;Performance&gt;</h1>');
    expect(html).toContain('<h1 id="evidence">Evidence</h1>');
    expect(html).toContain('<strong>first</strong>');
    expect(html).toContain('Connor Tran');
    expect(html).toContain('May 31, 2026');
    expect(html).toContain('1 min read');
    expect(html).toContain('<li><a href="/tags/system-design">system design</a></li>');
    expect(html).toContain('href="/blog"');
  });

  it('renders an author profile with biography, post links, and pagination', () => {
    const html = renderAuthor({
      id: 1,
      name: 'Connor <Tran>',
      slug: 'connor-tran',
      path: '/authors/connor-tran-aa1K2Lroie',
      bio: 'Backend engineer & writer.',
      posts,
      page: 2,
      total: 3,
      limit: 1,
    });

    expect(html).toContain('<h1>Connor &lt;Tran&gt;</h1>');
    expect(html).toContain('Backend engineer &amp; writer.');
    expect(html).toContain('3 published articles');
    expect(html).toContain(`href="${articlePath}"`);
    expect(html).toContain('href="/authors/connor-tran-aa1K2Lroie"');
    expect(html).toContain('href="/authors/connor-tran-aa1K2Lroie?page=3"');
  });

  it('renders static, private, and error fallback documents', () => {
    expect(renderStaticPage('about')).toContain('About Horizon');
    expect(renderStaticPage('contact')).toContain('canhtran210699@gmail.com');
    expect(renderStaticPage('cv')).toContain('Backend Engineer');
    // Guards the About fallback for an unknown route key.
    expect(renderStaticPage('write')).toContain('Write on Horizon');
    expect(renderPrivateShell()).toContain('JavaScript is required for this account page');
    expect(renderErrorPage(404)).toContain('Page not found');
    expect(renderErrorPage(503)).toContain('Temporarily unavailable');
  });

  it('injects one metadata block and semantic root while preserving immediate entry loading', () => {
    const indexHtml = `<!doctype html>
<html><head>
<!--app-meta:start--><meta name="description" content="old"><!--app-meta:end-->
<title>Horizon</title>
</head><body><div id="root"></div><script type="module" crossorigin src="/assets/app.js"></script></body></html>`;
    const headHtml = `<!--app-meta:start-->
<title>Article | Horizon</title>
<link rel="canonical" href="https://example.com${articlePath}" />
<!--app-meta:end-->`;
    const result = injectDocument(indexHtml, {
      headHtml,
      bodyHtml: '<main data-seo-fallback="true"><h1>Article</h1></main>',
      entryMode: 'immediate',
    });

    expect(result.match(/<title(?:\s[^>]*)?>/g)).toHaveLength(1);
    expect(result.match(/rel="canonical"/g)).toHaveLength(1);
    expect(result).toContain(
      '<div id="root"><main data-seo-fallback="true"><h1>Article</h1></main></div>',
    );
    expect(result).toContain(
      '<script type="module" crossorigin src="/assets/app.js"></script>',
    );
    expect(result).not.toContain('data-horizon-entry-loader="deferred"');
  });

  it('defers the Vite entry for public fallback documents', () => {
    const indexHtml = `<!doctype html>
<html><head><title>Horizon</title></head>
<body><div id="root"></div><script type="module" crossorigin src="/assets/app.js"></script></body></html>`;

    const result = injectDocument(indexHtml, {
      headHtml: '<title>Horizon</title>',
      bodyHtml: '<main data-seo-fallback="true"><h1>Horizon</h1></main>',
      entryMode: 'deferred',
    });

    expect(result).not.toContain(
      '<script type="module" crossorigin src="/assets/app.js"></script>',
    );
    expect(result).toContain('data-horizon-entry-loader="deferred"');
    expect(result).toContain('import(source)');
    expect(result).toContain('horizon_blog_token');
    expect(result).toContain('pointerdown');
    expect(result).toContain('keydown');
    expect(result).toContain('touchstart');
    expect(result).toContain('focusin');
    expect(result).toContain('8000');
    expect(result).toContain('data-horizon-fallback-style="true"');
    expect(result).toContain('[data-seo-fallback] li > p > a:only-child');
    expect(result).toContain('min-height: 44px');
    expect(result).not.toContain('@media (prefers-color-scheme: dark)');
    expect(result.match(/data-horizon-entry-loader="deferred"/g)).toHaveLength(1);
  });

  it('omits the Vite entry from static error documents', () => {
    const indexHtml = `<!doctype html>
<html><head><title>Horizon</title></head>
<body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`;

    const result = injectDocument(indexHtml, {
      headHtml: '<title>Page not found</title>',
      bodyHtml: '<main data-seo-fallback="true"><h1>Page not found</h1></main>',
      entryMode: 'omit',
    });

    expect(result).not.toContain('src="/assets/app.js"');
    expect(result).not.toContain('data-horizon-entry-loader');
    expect(result).not.toContain('data-horizon-fallback-style');
  });

  it('links article tags to tag pages', () => {
    const tagged = [{ ...posts[0], tags: ['api', 'c++', 'khoa-học', '<b>'] }];
    const html = [
      renderHome({ posts: tagged }),
      renderArchive({ posts: tagged, page: 1, total: 1, totalPages: 1 }),
      renderArticle(tagged[0]),
    ];

    for (const markup of html) {
      expect(markup).toContain('<li><a href="/tags/api">api</a></li>');
      expect(markup).toContain('<li><a href="/tags/c%2B%2B">c++</a></li>');
      expect(markup).toContain('<li><a href="/tags/khoa-h%E1%BB%8Dc">khoa-học</a></li>');
      expect(markup).toContain('<li><a href="/tags/%3Cb%3E">&lt;b&gt;</a></li>');
      expect(markup).not.toContain('<b>');
    }
  });

  it('links article tags by their key and leaves a name with no key as plain text', () => {
    const tagged = [{ ...posts[0], tags: ['React', '\u200b', 'a,b', '..'] }];

    for (const markup of [renderHome({ posts: tagged }), renderArticle(tagged[0])]) {
      expect(markup).toContain('<li><a href="/tags/react">React</a></li>');
      expect(markup).toContain('<li>a,b</li>');
      expect(markup).toContain('<li>..</li>');
      expect(markup.match(/href="\/tags\//g)).toHaveLength(1);
    }
  });

  it('renders a tag page with its count, posts, breadcrumb and pagination', () => {
    const html = renderTag({ tag: 'c++', posts, page: 2, total: 25, totalPages: 3 });

    expect(html).toContain('<main data-seo-fallback="true">');
    expect(html).toContain('<h1>#c++</h1>');
    expect(html).toContain('<p>Tag</p>');
    expect(html).not.toMatch(/topic/i);
    expect(html).toContain('25 published articles. Page 2 of 3.');
    expect(html).toContain(`href="${articlePath}"`);
    expect(html).toContain('<a href="/blog">Blog</a>');
    expect(html).toContain('rel="prev" href="/tags/c%2B%2B"');
    expect(html).toContain('rel="next" href="/tags/c%2B%2B?page=3"');
  });

  it('escapes the tag name in a tag page', () => {
    const html = renderTag({ tag: '<script>', posts, page: 1, total: 1, totalPages: 1 });

    expect(html).not.toContain('<script>');
    expect(html).toContain('<h1>#&lt;script&gt;</h1>');
    expect(html).toContain('1 published article.');
  });
});

describe('SEO topic rendering', () => {
  const topic = {
    id: 3,
    slug: 'engineering',
    name: 'Engineering',
    description: 'How software gets built.',
    hidden: false,
    postCount: 25,
    topAuthors: [
      { id: 1, name: 'Connor Tran', postCount: 12 },
      { id: 2, name: 'Ada', postCount: 1 },
    ],
  };

  it('renders a topic page with description, authors, posts and pagination', () => {
    const html = renderTopic({ topic, posts, page: 2, total: 25, totalPages: 3 });

    expect(html).toContain('<main data-seo-fallback="true">');
    expect(html).toContain('<p>Topic</p>');
    expect(html).toContain('<h1>Engineering</h1>');
    expect(html).toContain('<p>How software gets built.</p>');
    expect(html).toContain('25 published articles. Page 2 of 3.');
    expect(html).toContain('Who writes here');
    expect(html).toMatch(/<a href="\/authors\/[^"]+">Connor Tran<\/a> - 12 articles in Engineering/);
    expect(html).toContain('Ada</a> - 1 article in Engineering');
    expect(html).toContain(`href="${articlePath}"`);
    expect(html).toContain('<a href="/blog">Blog</a>');
    expect(html).toContain('rel="prev" href="/topics/engineering"');
    expect(html).toContain('rel="next" href="/topics/engineering?page=3"');
  });

  it('omits the authors section and the description when there are none', () => {
    const html = renderTopic({
      topic: { ...topic, description: '', topAuthors: [] },
      posts: [],
      page: 1,
      total: 0,
      totalPages: 1,
    });

    expect(html).not.toContain('Who writes here');
    expect(html).toContain('0 published articles.');
    expect(html).toContain('No published articles are available yet.');
    expect(html).not.toMatch(/null|undefined/);
  });

  it('escapes the topic name and description', () => {
    const html = renderTopic({
      topic: {
        ...topic,
        name: '<script>alert("x")</script> & "q"',
        description: '<img src=x onerror=alert(1)> it\'s',
        topAuthors: [{ id: 1, name: '<b>Ada</b>', postCount: 2 }],
      },
      posts,
      page: 1,
      total: 1,
      totalPages: 1,
    });

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &quot;q&quot;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; it&#39;s');
  });

  it('links the article topic', () => {
    const html = renderArticle({ ...posts[0], topic: { slug: 'engineering', name: 'Engineering' } });

    expect(html).toContain('<p>Topic: <a href="/topics/engineering">Engineering</a></p>');
  });

  it('renders no topic line for an article without one', () => {
    for (const value of [undefined, null, { slug: 'Bad Slug', name: 'Bad' }]) {
      const html = renderArticle({ ...posts[0], topic: value });

      expect(html).not.toContain('Topic:');
      expect(html).not.toContain('/topics/');
    }
  });
});

describe('SEO language markup', () => {
  const indexHtml = `<!doctype html>
<html lang="en"><head>
<!--app-meta:start--><meta name="description" content="old"><!--app-meta:end-->
<title>Horizon</title>
</head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`;

  it('marks a Vietnamese article with lang="vi"', () => {
    const html = renderArticle({ ...posts[0], language: 'vi' });

    expect(html).toContain('<article lang="vi">');
    expect(html.match(/<article/g)).toHaveLength(1);
  });

  it('marks an English article with lang="en"', () => {
    expect(renderArticle({ ...posts[0], language: 'en' })).toContain('<article lang="en">');
  });

  it('writes no lang for an article with no language', () => {
    for (const language of [null, undefined, 'fr', '"><script>x</script>']) {
      const html = renderArticle({ ...posts[0], language });

      expect(html).toContain('<article>');
      expect(html).not.toContain('<article lang');
      expect(html).not.toMatch(/lang="(null|unknown|undefined)"/);
      expect(html).not.toContain('<script>x');
    }
  });

  it('marks list items with their language', () => {
    const html = renderArchive({
      posts: [
        { ...posts[0], id: 1, language: 'vi' },
        { ...posts[0], id: 2, language: 'en' },
        { ...posts[0], id: 3, language: null },
      ],
      page: 1,
      total: 3,
      totalPages: 1,
    });

    expect(html).toContain('<article lang="vi">');
    expect(html).toContain('<article lang="en">');
    expect(html.match(/<article>/g)).toHaveLength(1);
    expect(html.match(/<article/g)).toHaveLength(3);
  });

  it('leaves the html lang of the document as en', () => {
    const result = injectDocument(indexHtml, {
      headHtml: '<!--app-meta:start--><title>Article</title><!--app-meta:end-->',
      bodyHtml: renderArticle({ ...posts[0], language: 'vi' }),
      entryMode: 'omit',
    });

    expect(result).toContain('<html lang="en">');
    expect(result).toContain('<article lang="vi">');
    expect(result.match(/<html[^>]*>/g)).toEqual(['<html lang="en">']);
  });
});

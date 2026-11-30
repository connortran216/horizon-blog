import { describe, expect, it } from 'vitest';
import {
  buildExcerpt,
  extractFirstImageUrl,
  getReadingTime,
  renderMarkdown,
  stripMarkdown,
} from './content.mjs';

describe('SEO content rendering', () => {
  it('renders useful semantic Markdown structures', () => {
    const html = renderMarkdown(`# API Safety

Measure *first* and **optimize second**.

> Evidence before changes.

1. Observe
2. Measure

| Signal | Meaning |
| --- | --- |
| p95 | Tail latency |

\`\`\`go
func main() {}
\`\`\`

[Read more](/blog/75)
`);

    expect(html).toContain('<h1 id="api-safety">API Safety</h1>');
    expect(html).toContain('<em>first</em>');
    expect(html).toContain('<strong>optimize second</strong>');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<table>');
    expect(html).toContain('<code class="language-go">');
    expect(html).toContain('<a href="/blog/75">Read more</a>');
  });

  it('escapes raw HTML and rejects executable links and images', () => {
    const html = renderMarkdown(`<script>alert("x")</script>

<img src=x onerror=alert(1)>

[unsafe](javascript:alert(1))

![tracker](data:image/svg+xml;base64,abc)

[safe](https://example.com)
`);

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('src="data:');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('<span>unsafe</span>');
    expect(html).toContain('<span role="img" aria-label="tracker">tracker</span>');
    expect(html).toContain(
      '<a href="https://example.com" rel="noopener noreferrer">safe</a>',
    );
  });

  it('creates stable unique heading ids and safe image markup', () => {
    const html = renderMarkdown(`# Same

## Same

![Cover](https://blog.connortran.io.vn/cover.png "Title")

![Protected](media://37)
`);

    expect(html).toContain('<h1 id="same">Same</h1>');
    expect(html).toContain('<h2 id="same-2">Same</h2>');
    expect(html).toContain(
      '<img src="https://blog.connortran.io.vn/cover.png" alt="Cover" title="Title" loading="lazy" />',
    );
    expect(html).toContain('<span role="img" aria-label="Protected">Protected</span>');
  });

  it('restores legacy Medium article links that were stored as root-relative paths', () => {
    const html = renderMarkdown(
      '[Django and FastAPI](/@connortran216/django-vs-fastapi-making-the-right-choice-for-your-project-014acdc63965)',
    );

    expect(html).toContain(
      '<a href="https://medium.com/@connortran216/django-vs-fastapi-making-the-right-choice-for-your-project-014acdc63965" rel="noopener noreferrer">Django and FastAPI</a>',
    );
  });

  it('derives plain text, excerpts, reading time, and first images from Markdown', () => {
    const markdown = `# A title

![alt](media://37)

[Performance work](https://example.com) starts with evidence, not guesses.
`;

    expect(stripMarkdown(markdown)).toBe(
      'A title Performance work starts with evidence, not guesses.',
    );
    expect(buildExcerpt(markdown, 34)).toBe('A title Performance work starts...');
    expect(getReadingTime('word '.repeat(201))).toBe(2);
    expect(extractFirstImageUrl(markdown)).toBe('media://37');
    expect(extractFirstImageUrl('<img src="/cover.png" alt="cover">')).toBe('/cover.png');
  });
});

describe('SEO embed blocks', () => {
  const fence = (language, body) => `\`\`\`${language}\n${body}\n\`\`\`\n`;
  const card = {
    url: 'https://dev.to/someone/a-post',
    title: 'A post',
    description: 'Short summary.',
    image_url: 'https://media.dev.to/cover.png',
    site_name: 'DEV Community',
  };

  it('renders a valid youtube block as a watch link and no iframe', () => {
    const html = renderMarkdown(fence('youtube', 'https://youtu.be/dQw4w9WgXcQ?t=42&list=PL1'));

    expect(html).toBe(
      '<p><a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ&amp;t=42" rel="noopener noreferrer">Watch the video on YouTube</a></p>\n',
    );
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('<pre');
  });

  it('renders a valid link card as an escaped link without an image', () => {
    const html = renderMarkdown(fence('link-card', JSON.stringify(card)));

    expect(html).toBe(
      '<p><a href="https://dev.to/someone/a-post" rel="noopener noreferrer">A post</a> - Short summary.</p>\n',
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain('media.dev.to');
  });

  it('uses the host when the card has no title', () => {
    const html = renderMarkdown(fence('link-card', JSON.stringify({ url: 'https://example.com/x' })));

    expect(html).toContain('>example.com</a>');
  });

  it('keeps an invalid block as escaped code', () => {
    const vimeo = renderMarkdown(fence('youtube', 'https://vimeo.com/123456789'));
    const evil = renderMarkdown(fence('youtube', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ'));
    const script = renderMarkdown(
      fence('link-card', JSON.stringify({ ...card, url: 'javascript:alert(1)' })),
    );
    const broken = renderMarkdown(fence('link-card', '{not json'));

    for (const html of [vimeo, evil, script, broken]) {
      expect(html).toContain('<pre><code class="language-');
      expect(html).not.toContain('<iframe');
      expect(html).not.toMatch(/<a href/);
    }
    expect(script).not.toContain('href=');
  });

  it('escapes markup inside a card title and description', () => {
    const html = renderMarkdown(
      fence(
        'link-card',
        JSON.stringify({
          ...card,
          title: '<img src=x onerror=alert(1)>',
          description: '<script>alert(2)</script>',
        }),
      ),
    );

    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;script&gt;alert(2)&lt;/script&gt;');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
  });

  it('never emits an image_url with a quote-breaking query', () => {
    const html = renderMarkdown(
      fence('link-card', JSON.stringify({ ...card, image_url: 'https://img.test/a.png?x="onerror="alert(1)' })),
    );

    expect(html).not.toContain('img.test');
    expect(html).not.toContain('onerror="');
  });

  it('does not turn an indented code block into an embed', () => {
    const html = renderMarkdown(`    ${JSON.stringify(card)}\n`);

    expect(html).toContain('<pre><code>');
    expect(html).not.toMatch(/<a href/);
  });

  it('treats YouTube and a fence with extra words like the app does', () => {
    const upper = renderMarkdown(fence('YouTube', 'https://youtu.be/dQw4w9WgXcQ'));
    const extra = renderMarkdown(fence('youtube extra', 'https://youtu.be/dQw4w9WgXcQ'));

    expect(upper).toContain('Watch the video on YouTube');
    expect(extra).toContain('Watch the video on YouTube');
  });
});

import { buildExcerpt } from './content.mjs';
import {
  AUTHOR_PAGE_SIZE,
  BLOG_PAGE_SIZE,
  TAG_SITEMAP_MIN_POSTS,
  TOPIC_SITEMAP_MIN_POSTS,
  isTopicSlug,
  resolvePublicTagKey,
  toCanonicalUrl,
  toPublicPostPath,
  toPublicSeriesPath,
  toPublicTagPath,
  toPublicTopicPath,
} from './urls.mjs';

const SERIES_PAGE_SIZE = 9;

const escapeXml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const toIsoDate = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const toRssDate = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toUTCString();
};

const newestModifiedDate = (posts) => {
  const timestamps = posts
    .map((post) => post.updatedAt || post.createdAt)
    .map((value) => new Date(value || 0).getTime())
    .filter(Number.isFinite);
  return timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : undefined;
};

const addPaginatedUrls = ({ urls, origin, basePath, posts, pageSize }) => {
  const pageCount = Math.max(1, Math.ceil(posts.length / pageSize));
  const lastModified = newestModifiedDate(posts);
  for (let page = 1; page <= pageCount; page += 1) {
    urls.push({
      location: toCanonicalUrl(origin, page === 1 ? basePath : `${basePath}?page=${page}`),
      lastModified,
    });
  }
};

export const renderRobots = (origin) => `User-agent: *
Allow: /

Sitemap: ${toCanonicalUrl(origin, '/sitemap.xml')}
`;

export const renderSitemap = ({ origin, posts, series = [], topics = [] }) => {
  const published = posts.filter((post) => post.status === 'published');
  const urls = [
    { location: toCanonicalUrl(origin, '/') },
    { location: toCanonicalUrl(origin, '/about') },
    { location: toCanonicalUrl(origin, '/cv') },
    { location: toCanonicalUrl(origin, '/contact') },
    { location: toCanonicalUrl(origin, '/write') },
  ];

  addPaginatedUrls({
    urls,
    origin,
    basePath: '/blog',
    posts: published,
    pageSize: BLOG_PAGE_SIZE,
  });

  addPaginatedUrls({
    urls,
    origin,
    basePath: '/series',
    posts: series,
    pageSize: SERIES_PAGE_SIZE,
  });

  for (const item of series) {
    urls.push({
      location: toCanonicalUrl(origin, toPublicSeriesPath(item.slug)),
      lastModified: toIsoDate(item.updatedAt),
    });
  }

  const postsByAuthor = new Map();
  const postsByTag = new Map();
  const postsByTopic = new Map();
  for (const post of published) {
    if (post.topic?.slug) {
      const group = postsByTopic.get(post.topic.slug) ?? [];
      group.push(post);
      postsByTopic.set(post.topic.slug, group);
    }

    // Counted from the published posts already loaded, never from the tag list's
    // `usage_count`, which can be a week stale and may include drafts.
    // Grouped by key, the tag's canonical name, and only for names the gateway
    // would serve: a name with a comma or past the backend's limit is a 404.
    for (const tag of new Set((post.tags ?? []).map(resolvePublicTagKey).filter(Boolean))) {
      const group = postsByTag.get(tag) ?? [];
      group.push(post);
      postsByTag.set(tag, group);
    }

    const group = postsByAuthor.get(String(post.author.id)) || { path: post.author.path, posts: [] };
    group.posts.push(post);
    postsByAuthor.set(String(post.author.id), group);
    urls.push({
      location: toCanonicalUrl(origin, toPublicPostPath(post.id)),
      lastModified: toIsoDate(post.updatedAt || post.createdAt),
      imageLocation: post.hasImage
        ? toCanonicalUrl(origin, `/seo/post-image/${post.id}`)
        : undefined,
    });
  }

  for (const { path, posts: authorPosts } of [...postsByAuthor.values()].sort((left, right) =>
    left.path.localeCompare(right.path),
  )) {
    addPaginatedUrls({
      urls,
      origin,
      basePath: path,
      posts: authorPosts,
      pageSize: AUTHOR_PAGE_SIZE,
    });
  }

  // A tag below the threshold is a thin page: the gateway serves it noindex, so
  // the sitemap leaves it out.
  for (const [tag, tagPosts] of [...postsByTag.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    if (tagPosts.length < TAG_SITEMAP_MIN_POSTS) continue;
    addPaginatedUrls({
      urls,
      origin,
      basePath: toPublicTagPath(tag),
      posts: tagPosts,
      pageSize: BLOG_PAGE_SIZE,
    });
  }

  // `topics` is the visible list (hidden topics are never returned), and the counts
  // come from the published posts already loaded, so one request to `/topics` is the
  // sitemap's whole cost. A visible topic with no post is an empty page the gateway
  // serves noindex, and a post whose topic is not in the list adds nothing.
  for (const { slug } of [...topics].sort((left, right) => left.slug.localeCompare(right.slug))) {
    if (!isTopicSlug(slug)) continue;
    const topicPosts = postsByTopic.get(slug) ?? [];
    if (topicPosts.length < TOPIC_SITEMAP_MIN_POSTS) continue;
    addPaginatedUrls({
      urls,
      origin,
      basePath: toPublicTopicPath(slug),
      posts: topicPosts,
      pageSize: BLOG_PAGE_SIZE,
    });
  }

  const unique = new Map(urls.map((entry) => [entry.location, entry]));
  const body = [...unique.values()]
    .map(
      ({ location, lastModified, imageLocation }) =>
        `  <url>\n    <loc>${escapeXml(location)}</loc>${lastModified ? `\n    <lastmod>${escapeXml(lastModified)}</lastmod>` : ''}${imageLocation ? `\n    <image:image>\n      <image:loc>${escapeXml(imageLocation)}</image:loc>\n    </image:image>` : ''}\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${body}
</urlset>
`;
};

const LANGUAGE_NAMES = { en: 'English', vi: 'Vietnamese' };

export const renderRss = ({ origin, posts, config, language: requestedLanguage }) => {
  // Only a known language selects a language feed; anything else is the default feed.
  const language = Object.hasOwn(LANGUAGE_NAMES, requestedLanguage) ? requestedLanguage : undefined;
  // The backend filters by language already; this keeps the feed right if it ever does not.
  const published = posts
    .filter((post) => post.status === 'published' && (!language || post.language === language))
    .toSorted(
      (left, right) =>
        new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime(),
    )
    .slice(0, 50);

  const items = published
    .map((post) => {
      const url = toCanonicalUrl(origin, toPublicPostPath(post.id));
      const pubDate = toRssDate(post.createdAt);
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <description>${escapeXml(buildExcerpt(post.contentMarkdown, 300))}</description>
      <dc:creator>${escapeXml(post.author.name)}</dc:creator>${LANGUAGE_NAMES[post.language] ? `\n      <dc:language>${escapeXml(post.language)}</dc:language>` : ''}${pubDate ? `\n      <pubDate>${escapeXml(pubDate)}</pubDate>` : ''}${post.tags.map((tag) => `\n      <category>${escapeXml(tag)}</category>`).join('')}
    </item>`;
    })
    .join('\n');

  const lastBuildDate = toRssDate(published[0]?.updatedAt || published[0]?.createdAt);
  const feedUrl = toCanonicalUrl(
    origin,
    language ? `${config.feedPath}?lang=${language}` : config.feedPath,
  );
  const title = language
    ? `${config.siteName} Blog - ${LANGUAGE_NAMES[language]}`
    : `${config.siteName} Blog`;
  const description = language
    ? `${config.siteDescription} ${LANGUAGE_NAMES[language]} blogs only.`
    : config.siteDescription;

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(title)}</title>
    <link>${escapeXml(toCanonicalUrl(origin, '/blog'))}</link>
    <description>${escapeXml(description)}</description>
    <language>${escapeXml(language || config.language)}</language>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />${lastBuildDate ? `\n    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>` : ''}
${items}
  </channel>
</rss>
`;
};

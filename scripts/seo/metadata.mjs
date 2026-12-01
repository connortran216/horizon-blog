import {
  toCanonicalUrl,
  toPublicAuthorPath,
  toPublicPostPath,
  toPublicTagPath,
  toPublicTopicPath,
} from './urls.mjs';

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export const serializeJsonLd = (value) =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

const absoluteUrl = (origin, value) => {
  if (!value) return undefined;
  try {
    return new URL(value, `${origin}/`).toString();
  } catch {
    return undefined;
  }
};

const stableImageUrl = (origin, imageUrl, config) => {
  const candidate = absoluteUrl(origin, imageUrl);
  if (!candidate || /[?&]X-Amz-/i.test(candidate)) {
    return absoluteUrl(origin, config.defaultImagePath);
  }
  return candidate;
};

const robotsContent = (indexing) => {
  if (indexing === 'index-follow') return 'index,follow,max-image-preview:large';
  if (indexing === 'noindex-follow') return 'noindex,follow,noarchive';
  return 'noindex,nofollow,noarchive';
};

const siteAuthorPath = (config) => toPublicAuthorPath(config.authorUserId, config.authorName);

const authorEntityId = (origin, authorPath) => `${toCanonicalUrl(origin, authorPath)}#person`;

export const createPageMetadata = ({
  config,
  origin,
  canonicalPath,
  canonicalOverride,
  indexing,
  title,
  description,
  type = 'website',
  imageUrl,
  publishedTime,
  modifiedTime,
  author,
  tags = [],
  previousUrl,
  nextUrl,
  locale = config.locale,
  jsonLd = [],
}) => ({
  title: title === config.siteName ? title : `${title} | ${config.siteName}`,
  socialTitle: title,
  description,
  // This page's own address: what shares (og:url) and structured data point at.
  pageUrl: canonicalPath ? toCanonicalUrl(origin, canonicalPath) : undefined,
  // An imported post names where it first appeared; only <link rel="canonical"> follows it.
  canonicalUrl: canonicalPath
    ? (canonicalOverride ?? toCanonicalUrl(origin, canonicalPath))
    : undefined,
  robots: robotsContent(indexing),
  type,
  imageUrl: stableImageUrl(origin, imageUrl, config),
  imageAlt: title,
  publishedTime,
  modifiedTime,
  author,
  tags,
  previousUrl: absoluteUrl(origin, previousUrl),
  nextUrl: absoluteUrl(origin, nextUrl),
  feedUrl: toCanonicalUrl(origin, config.feedPath),
  siteName: config.siteName,
  locale,
  jsonLd,
});

export const createSiteSchemas = ({ config, origin }) => [
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    url: `${origin}/`,
    name: config.siteName,
    description: config.siteDescription,
    inLanguage: config.language,
    publisher: { '@id': authorEntityId(origin, siteAuthorPath(config)) },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': authorEntityId(origin, siteAuthorPath(config)),
    name: config.authorName,
    alternateName: config.authorAlternateName,
    url: toCanonicalUrl(origin, siteAuthorPath(config)),
    image: config.authorImageUrl,
    sameAs: config.authorSameAs,
  },
];

export const createBlogSchemas = ({ config, origin, posts = [] }) => [
  ...createSiteSchemas({ config, origin }),
  {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${origin}/blog#blog`,
    url: `${origin}/blog`,
    name: `${config.siteName} Blog`,
    description: config.siteDescription,
    inLanguage: config.language,
    publisher: { '@id': authorEntityId(origin, siteAuthorPath(config)) },
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: toCanonicalUrl(origin, toPublicPostPath(post.id)),
    })),
  },
];

export const createTagSchemas = ({ config, origin, tag, total, posts = [] }) => {
  const tagUrl = toCanonicalUrl(origin, toPublicTagPath(tag));
  const name = `#${tag}`;

  return [
    ...createSiteSchemas({ config, origin }),
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': `${tagUrl}#collection`,
      url: tagUrl,
      name,
      description: `Blogs tagged ${tag} on ${config.siteName}.`,
      inLanguage: config.language,
      isPartOf: { '@id': `${origin}/blog#blog` },
      numberOfItems: total,
      hasPart: posts.map((post) => ({
        '@type': 'BlogPosting',
        headline: post.title,
        url: toCanonicalUrl(origin, toPublicPostPath(post.id)),
        datePublished: post.createdAt,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
        { '@type': 'ListItem', position: 3, name, item: tagUrl },
      ],
    },
  ];
};

export const createTopicSchemas = ({ config, origin, topic, total, posts = [] }) => {
  const topicUrl = toCanonicalUrl(origin, toPublicTopicPath(topic.slug));

  return [
    ...createSiteSchemas({ config, origin }),
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': `${topicUrl}#collection`,
      url: topicUrl,
      name: topic.name,
      description: topic.description || `Blogs about ${topic.name} on ${config.siteName}.`,
      inLanguage: config.language,
      isPartOf: { '@id': `${origin}/blog#blog` },
      numberOfItems: total,
      hasPart: posts.map((post) => ({
        '@type': 'BlogPosting',
        headline: post.title,
        url: toCanonicalUrl(origin, toPublicPostPath(post.id)),
        datePublished: post.createdAt,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
        { '@type': 'ListItem', position: 3, name: topic.name, item: topicUrl },
      ],
    },
  ];
};

export const createArticleSchemas = ({ config, origin, post }) => {
  const articleUrl = toCanonicalUrl(origin, toPublicPostPath(post.id));
  const authorUrl = toCanonicalUrl(origin, post.author.path);

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      '@id': `${articleUrl}#article`,
      url: articleUrl,
      mainEntityOfPage: articleUrl,
      headline: post.title,
      description: post.description,
      ...(post.hasImage
        ? { image: toCanonicalUrl(origin, `/seo/post-image/${post.id}`) }
        : {}),
      datePublished: post.createdAt,
      dateModified: post.updatedAt || post.createdAt,
      ...(post.language ? { inLanguage: post.language } : {}),
      author: {
        '@type': 'Person',
        '@id': authorEntityId(origin, post.author.path),
        name: post.author.name,
        url: authorUrl,
      },
      publisher: {
        '@type': 'Person',
        '@id': authorEntityId(origin, siteAuthorPath(config)),
        name: config.authorName,
        url: toCanonicalUrl(origin, siteAuthorPath(config)),
        image: config.authorImageUrl,
      },
      keywords: post.tags,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: `${origin}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Blog',
          item: `${origin}/blog`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: post.title,
          item: articleUrl,
        },
      ],
    },
  ];
};

export const createAuthorSchemas = ({ config, origin, author }) => {
  const authorUrl = toCanonicalUrl(origin, author.path);
  const primaryAuthor = String(author.id) === String(config.authorUserId);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      '@id': `${authorUrl}#profile`,
      url: authorUrl,
      name: `${author.name} - Author`,
      description: author.bio || `Published writing by ${author.name}.`,
      inLanguage: config.language,
      mainEntity: {
        '@type': 'Person',
        '@id': `${authorUrl}#person`,
        name: author.name,
        url: authorUrl,
        description: author.bio || undefined,
        identifier: author.id ? String(author.id) : undefined,
        alternateName: primaryAuthor ? config.authorAlternateName : undefined,
        image: primaryAuthor ? config.authorImageUrl : undefined,
        sameAs: primaryAuthor ? config.authorSameAs : undefined,
        agentInteractionStatistic: Number.isFinite(author.total)
          ? {
            '@type': 'InteractionCounter',
            interactionType: 'https://schema.org/WriteAction',
            userInteractionCount: author.total,
          }
          : undefined,
      },
      hasPart: (author.posts || []).map((post) => ({
        '@type': 'Article',
        headline: post.title,
        url: toCanonicalUrl(origin, toPublicPostPath(post.id)),
        datePublished: post.createdAt,
        author: { '@id': `${authorUrl}#person` },
      })),
    },
  ];
};

const LANGUAGE_FEEDS = [
  { language: 'en', name: 'English' },
  { language: 'vi', name: 'Vietnamese' },
];

const renderMeta = (name, content, property = false) =>
  content
    ? `<meta data-horizon-seo="true" ${property ? 'property' : 'name'}="${escapeHtml(name)}" content="${escapeHtml(content)}" />`
    : undefined;

export const renderHead = (metadata) => {
  const tags = [
    `<title data-horizon-seo="true">${escapeHtml(metadata.title)}</title>`,
    renderMeta('description', metadata.description),
    renderMeta('robots', metadata.robots),
    metadata.canonicalUrl
      ? `<link data-horizon-seo="true" rel="canonical" href="${escapeHtml(metadata.canonicalUrl)}" />`
      : undefined,
    metadata.previousUrl
      ? `<link data-horizon-seo="true" rel="prev" href="${escapeHtml(metadata.previousUrl)}" />`
      : undefined,
    metadata.nextUrl
      ? `<link data-horizon-seo="true" rel="next" href="${escapeHtml(metadata.nextUrl)}" />`
      : undefined,
    `<link data-horizon-seo="true" rel="alternate" type="application/rss+xml" title="${escapeHtml(metadata.siteName)} RSS Feed" href="${escapeHtml(metadata.feedUrl)}" />`,
    ...LANGUAGE_FEEDS.map(
      ({ language, name }) =>
        `<link data-horizon-seo="true" rel="alternate" type="application/rss+xml" hreflang="${language}" title="${escapeHtml(metadata.siteName)} RSS Feed - ${name}" href="${escapeHtml(`${metadata.feedUrl}?lang=${language}`)}" />`,
    ),
    renderMeta('og:site_name', metadata.siteName, true),
    renderMeta('og:locale', metadata.locale, true),
    renderMeta('og:title', metadata.socialTitle, true),
    renderMeta('og:description', metadata.description, true),
    renderMeta('og:type', metadata.type, true),
    renderMeta('og:url', metadata.pageUrl, true),
    renderMeta('og:image', metadata.imageUrl, true),
    renderMeta('og:image:alt', metadata.imageAlt, true),
    renderMeta('twitter:card', 'summary_large_image'),
    renderMeta('twitter:title', metadata.socialTitle),
    renderMeta('twitter:description', metadata.description),
    renderMeta('twitter:image', metadata.imageUrl),
    renderMeta('twitter:image:alt', metadata.imageAlt),
    renderMeta('article:published_time', metadata.publishedTime, true),
    renderMeta('article:modified_time', metadata.modifiedTime, true),
    renderMeta('article:author', metadata.author, true),
    ...metadata.tags.map((tag) => renderMeta('article:tag', tag, true)),
    ...metadata.jsonLd.map(
      (schema) =>
        `<script data-horizon-seo="true" type="application/ld+json">${serializeJsonLd(schema)}</script>`,
    ),
  ].filter(Boolean);

  return `<!--app-meta:start-->\n    ${tags.join('\n    ')}\n    <!--app-meta:end-->`;
};

import { buildExcerpt } from './content.mjs';
import {
  isTopicSlug,
  legacyAuthorSlug,
  normalizePostLanguage,
  normalizeTagKey,
  slugifyAuthorName,
  tagResultBelongsToTag,
  toPublicAuthorPath,
  toTopicApiPath,
  topicResultBelongsToTopic,
} from './urls.mjs';

/**
 * The most entries the cache keeps. Tag pages are keyed by a name the visitor
 * chose, so without a cap the cache would grow with every name a crawler tries.
 */
export const CACHE_MAX_ENTRIES = 500;

export class BackendError extends Error {
  constructor(message, { status = 503, transient = true, cause } = {}) {
    super(message, { cause });
    this.name = 'BackendError';
    this.status = status;
    this.transient = transient;
  }
}

const normalizeOptionalText = (value) => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
};

const normalizeSummaryExcerpt = (value) => {
  const excerpt = normalizeOptionalText(value);
  if (!excerpt) return undefined;
  const cleaned = excerpt.replace(/<br\s*\/\s*/gi, ' ').replace(/^\s*\d+\.\d+\s+/, '');
  return buildExcerpt(cleaned) || undefined;
};

// A post's topic, or null when the API sent none or a malformed one.
const normalizeTopicRef = (value) => {
  if (!value || typeof value !== 'object') return null;
  const name = normalizeOptionalText(value.name);
  return isTopicSlug(value.slug) && name ? { slug: value.slug, name } : null;
};

const canResolveImage = (imageUrl, config) => {
  if (!imageUrl) return false;
  if (/^media:\/\/\d+$/.test(imageUrl)) return true;

  try {
    const url = new URL(imageUrl);
    return url.protocol === 'https:' && config.allowedImageHosts.has(url.hostname);
  } catch {
    return false;
  }
};

const toAuthorPath = (authorId, authorName) => {
  try {
    return toPublicAuthorPath(authorId, authorName);
  } catch {
    throw new BackendError('Published post author not found', { status: 404, transient: false });
  }
};

const normalizePost = (record, config) => {
  if (!record || record.status !== 'published' || !record.title || !record.id) {
    throw new BackendError('Published post not found', { status: 404, transient: false });
  }

  const sourceAuthor = record.owner?.name ? record.owner : record.user;
  const authorId = sourceAuthor?.id ?? record.user_id;
  const authorName = normalizeOptionalText(sourceAuthor?.name);
  if (!authorId || !authorName) {
    throw new BackendError('Published post author not found', { status: 404, transient: false });
  }

  const contentMarkdown = String(record.content_markdown || '');

  return {
    id: record.id,
    title: String(record.title),
    contentMarkdown,
    hasImage: canResolveImage(extractFirstImageUrl(contentMarkdown), config),
    createdAt: normalizeOptionalText(record.created_at),
    updatedAt: normalizeOptionalText(record.updated_at),
    status: 'published',
    author: {
      id: authorId,
      name: authorName,
      slug: slugifyAuthorName(authorName),
      path: toAuthorPath(authorId, authorName),
      avatarUrl: normalizeOptionalText(sourceAuthor?.avatar_url),
    },
    tags: Array.isArray(record.tags)
      ? record.tags.map((tag) => normalizeOptionalText(tag?.name)).filter(Boolean)
      : [],
    topic: normalizeTopicRef(record.topic),
    language: normalizePostLanguage(record.language),
  };
};

const normalizePostSummary = (record, config) => {
  if (!record || record.status !== 'published' || !record.title || !record.id) {
    throw new BackendError('Published post summary not found', {
      status: 404,
      transient: false,
    });
  }

  const sourceAuthor = record.owner?.name ? record.owner : record.user;
  const authorId = sourceAuthor?.id ?? record.user_id;
  const authorName = normalizeOptionalText(sourceAuthor?.name);
  if (!authorId || !authorName) {
    throw new BackendError('Published post summary author not found', {
      status: 404,
      transient: false,
    });
  }

  const imageUrl = normalizeOptionalText(record.cover_image);

  return {
    id: record.id,
    title: String(record.title),
    contentMarkdown: '',
    description: normalizeSummaryExcerpt(record.excerpt),
    readingTime: Math.max(1, Number(record.reading_time) || 1),
    hasImage: canResolveImage(imageUrl, config),
    createdAt: normalizeOptionalText(record.published_at || record.created_at),
    updatedAt: normalizeOptionalText(record.updated_at || record.published_at),
    status: 'published',
    author: {
      id: authorId,
      name: authorName,
      slug: slugifyAuthorName(authorName),
      path: toAuthorPath(authorId, authorName),
      avatarUrl: normalizeOptionalText(sourceAuthor?.avatar_url),
    },
    tags: Array.isArray(record.tags)
      ? record.tags.map((tag) => normalizeOptionalText(tag?.name)).filter(Boolean)
      : [],
    topic: normalizeTopicRef(record.topic),
    language: normalizePostLanguage(record.language),
  };
};

const normalizeTopicAuthor = (record) => {
  const id = Number(record?.id);
  const name = normalizeOptionalText(record?.name);
  const postCount = record?.post_count;
  if (!Number.isInteger(id) || id <= 0 || !name) return [];
  if (!Number.isInteger(postCount) || postCount < 0) return [];
  return [
    { id, name, avatarUrl: normalizeOptionalText(record?.avatar_url), postCount },
  ];
};

const topicNotFound = () =>
  new BackendError('Topic not found', { status: 404, transient: false });

const normalizeTopicDetail = (record, slug) => {
  const id = record?.id;
  const name = normalizeOptionalText(record?.name);
  // An answer for another slug is not this topic's page.
  if (!Number.isInteger(id) || id <= 0 || record?.slug !== slug || !name) throw topicNotFound();
  return {
    id,
    slug,
    name,
    description: normalizeOptionalText(record.description) ?? '',
    hidden: record.hidden === true,
    postCount: Number.isInteger(record.post_count) && record.post_count >= 0 ? record.post_count : 0,
    topAuthors: Array.isArray(record.top_authors)
      ? record.top_authors.flatMap(normalizeTopicAuthor).slice(0, 5)
      : [],
  };
};

const normalizeSeriesAuthor = (record) => {
  const id = Number(record?.id);
  const name = normalizeOptionalText(record?.name);
  if (!id || !name) {
    throw new BackendError('Public Series author not found', { status: 404, transient: false });
  }
  return { id, name };
};

const normalizeSeriesSummary = (record) => {
  const id = Number(record?.id);
  const slug = normalizeOptionalText(record?.slug);
  const title = normalizeOptionalText(record?.title);
  const partCount = Number(record?.part_count);
  if (!id || !slug || !title || !Number.isInteger(partCount) || partCount < 1) {
    throw new BackendError('Public Series not found', { status: 404, transient: false });
  }
  return {
    id,
    slug,
    title,
    description: normalizeOptionalText(record?.description),
    author: normalizeSeriesAuthor(record?.author),
    partCount,
    updatedAt: normalizeOptionalText(record?.updated_at),
  };
};

const normalizeSeries = (record) => {
  const parts = Array.isArray(record?.parts)
    ? record.parts.flatMap((part) => {
      const postId = Number(part?.post_id);
      const title = normalizeOptionalText(part?.title);
      const position = Number(part?.position);
      if (!postId || !title || !Number.isInteger(position) || position < 1) return [];
      return [
        {
          postId,
          title,
          description: normalizeSummaryExcerpt(part?.excerpt),
          readingTime: Math.max(1, Number(part?.reading_time) || 1),
          tags: Array.isArray(part?.tags)
            ? part.tags.map((tag) => normalizeOptionalText(tag?.name)).filter(Boolean)
            : [],
          position,
          publishedAt: normalizeOptionalText(part?.published_at),
        },
      ];
    })
    : [];
  if (!record?.id || !record?.slug || !record?.title || parts.length === 0) {
    throw new BackendError('Public Series not found', { status: 404, transient: false });
  }
  return {
    id: Number(record.id),
    slug: String(record.slug),
    title: String(record.title),
    description: normalizeOptionalText(record.description),
    author: normalizeSeriesAuthor(record.author),
    parts,
    partCount: parts.length,
    updatedAt: normalizeOptionalText(record.updated_at),
  };
};

const extractFirstImageUrl = (markdown) => {
  const markdownMatch = String(markdown || '').match(/!\[[^\]]*]\(([^)]+)\)/);
  if (markdownMatch?.[1]) {
    const raw = markdownMatch[1].trim();
    const match = raw.match(/^<([^>]+)>|^(\S+)/);
    if (match?.[1] || match?.[2]) return match[1] || match[2];
  }

  const htmlMatch = String(markdown || '').match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
  return htmlMatch?.[1];
};

/**
 * A listing page the backend answered with no posts although the listing has some,
 * or beyond its last page. Such pages are unbounded in number (`?page=99999`), so
 * they are not worth a cache slot.
 */
const isPastTheEnd = ({ posts, page, limit, total }) =>
  total > 0 && (posts.length === 0 || (limit > 0 && page > Math.ceil(total / limit)));

export const createCache = ({ ttlMs, staleTtlMs, now, maxEntries = CACHE_MAX_ENTRIES }) => {
  const values = new Map();
  const pending = new Map();

  // `cacheable` lets a caller keep a value out of the cache (a page past the end of
  // a listing) while still returning it and still sharing the in-flight load.
  const load = async (key, loader, { cacheable = () => true } = {}) => {
    const cached = values.get(key);
    const age = cached ? now() - cached.timestamp : Infinity;
    if (cached && age < ttlMs) {
      // A fresh hit moves to the back of the eviction order, so a hot entry (home,
      // archive) is not evicted by a flood of distinct keys.
      values.delete(key);
      values.set(key, cached);
      return cached.value;
    }
    if (pending.has(key)) return pending.get(key);

    const promise = Promise.resolve()
      .then(loader)
      .then((value) => {
        if (!cacheable(value)) return value;
        // Deleted first so a refreshed key moves to the back of the eviction order.
        values.delete(key);
        values.set(key, { value, timestamp: now() });
        while (values.size > maxEntries) values.delete(values.keys().next().value);
        return value;
      })
      .catch((error) => {
        if (cached && age < staleTtlMs && error?.transient !== false) {
          return cached.value;
        }
        throw error;
      })
      .finally(() => {
        pending.delete(key);
      });

    pending.set(key, promise);
    return promise;
  };

  return { load };
};

export const createBackendClient = (
  config,
  { fetchImpl = globalThis.fetch, now = Date.now } = {},
) => {
  const cache = createCache({
    ttlMs: config.cacheTtlMs,
    staleTtlMs: config.staleTtlMs,
    now,
  });

  const requestJson = async (path, options = {}) => {
    let lastError;

    for (const host of config.backendHosts) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);

      try {
        const response = await fetchImpl(`${host}${path}`, {
          ...options,
          signal: controller.signal,
        });

        if (!response.ok) {
          const transient =
            response.status >= 500 || response.status === 408 || response.status === 429;
          const error = new BackendError(`Backend returned ${response.status} for ${path}`, {
            status: transient ? 503 : response.status,
            transient,
          });
          if (!transient) throw error;
          lastError = error;
          continue;
        }

        return await response.json();
      } catch (error) {
        if (error instanceof BackendError && !error.transient) throw error;
        lastError =
          error instanceof BackendError
            ? error
            : new BackendError(`Backend request failed for ${path}`, { cause: error });
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError || new BackendError(`No backend host available for ${path}`);
  };

  const getPublishedPost = (id) =>
    cache.load(`post:${id}`, async () => {
      const payload = await requestJson(`/posts/${encodeURIComponent(id)}`);
      return normalizePost(payload?.data ?? payload, config);
    });

  const listPublishedPosts = ({ page = 1, limit = 100 } = {}) =>
    cache.load(`posts:${page}:${limit}`, async () => {
      const query = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status: 'published',
      });
      const payload = await requestJson(`/posts?${query}`);
      const records = Array.isArray(payload?.data) ? payload.data : [];
      const posts = records.flatMap((record) => {
        try {
          return [normalizePost(record, config)];
        } catch (error) {
          if (error instanceof BackendError && error.status === 404) return [];
          throw error;
        }
      });

      return {
        posts,
        page: Number(payload?.page || page),
        limit: Number(payload?.limit || limit),
        total: Number(payload?.total ?? posts.length),
      };
    });

  const listPublishedPostSummaries = ({ page = 1, limit = 9 } = {}) =>
    cache.load(`post-summaries:${page}:${limit}`, async () => {
      const query = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status: 'published',
      });
      const payload = await requestJson(`/posts/summaries?${query}`);
      const records = Array.isArray(payload?.data) ? payload.data : [];
      const posts = records.flatMap((record) => {
        try {
          return [normalizePostSummary(record, config)];
        } catch (error) {
          if (error instanceof BackendError && error.status === 404) return [];
          throw error;
        }
      });

      return {
        posts,
        page: Number(payload?.page || page),
        limit: Number(payload?.limit || limit),
        total: Number(payload?.total ?? posts.length),
      };
    }, { cacheable: (result) => !isPastTheEnd(result) });

  const listAuthorPostSummaries = (id, { page = 1, limit = 6 } = {}) =>
    cache.load(`author-summaries:${id}:${page}:${limit}`, async () => {
      const query = new URLSearchParams({
        user_id: String(id),
        page: String(page),
        limit: String(limit),
        status: 'published',
      });
      const payload = await requestJson(`/posts/summaries?${query}`);
      const records = Array.isArray(payload?.data) ? payload.data : [];
      const posts = records.flatMap((record) => {
        try {
          return [normalizePostSummary(record, config)];
        } catch (error) {
          if (error instanceof BackendError && error.status === 404) return [];
          throw error;
        }
      });

      return {
        posts,
        page: Number(payload?.page || page),
        limit: Number(payload?.limit || limit),
        total: Number(payload?.total ?? posts.length),
      };
    }, { cacheable: (result) => !isPastTheEnd(result) });

  const listTagPostSummaries = (tag, { page = 1, limit = 9 } = {}) =>
    cache.load(`tag-summaries:${tag}:${page}:${limit}`, async () => {
      const query = new URLSearchParams({
        tags: String(tag),
        page: String(page),
        limit: String(limit),
        status: 'published',
      });
      const payload = await requestJson(`/posts/summaries?${query}`);
      const records = Array.isArray(payload?.data) ? payload.data : [];
      const posts = records.flatMap((record) => {
        try {
          return [normalizePostSummary(record, config)];
        } catch (error) {
          if (error instanceof BackendError && error.status === 404) return [];
          throw error;
        }
      });

      // The backend ignores a tag it cannot resolve and returns the whole archive.
      // Throwing leaves nothing in the cache for a name a visitor made up.
      const result = {
        posts,
        page: Number(payload?.page || page),
        limit: Number(payload?.limit || limit),
        total: Number(payload?.total ?? posts.length),
      };
      // A page past the tag's last page is not a page either, and there are as many
      // of them as a visitor cares to ask for.
      if (!tagResultBelongsToTag(normalizeTagKey(tag), posts) || isPastTheEnd(result)) {
        throw new BackendError('Tag page not found', { status: 404, transient: false });
      }

      return result;
    });

  const listTopicPostSummaries = (slug, { page = 1, limit = 9 } = {}) => {
    if (!isTopicSlug(slug)) return Promise.reject(topicNotFound());

    return cache.load(`topic-summaries:${slug}:${page}:${limit}`, async () => {
      const query = new URLSearchParams({
        topic: slug,
        page: String(page),
        limit: String(limit),
        status: 'published',
      });
      const payload = await requestJson(`/posts/summaries?${query}`);
      const records = Array.isArray(payload?.data) ? payload.data : [];
      const posts = records.flatMap((record) => {
        try {
          return [normalizePostSummary(record, config)];
        } catch (error) {
          if (error instanceof BackendError && error.status === 404) return [];
          throw error;
        }
      });

      const result = {
        posts,
        page: Number(payload?.page || page),
        limit: Number(payload?.limit || limit),
        total: Number(payload?.total ?? posts.length),
      };
      // A backend that ignores `topic=` returns the whole archive; throwing leaves
      // nothing cached. A page past the topic's last page is not a page either, and
      // an empty topic has only a first one.
      if (
        !topicResultBelongsToTopic(slug, posts) ||
        (page > 1 && (isPastTheEnd(result) || result.total === 0))
      ) {
        throw topicNotFound();
      }

      return result;
    }, {
      // An empty page 1 is what the backend answers for any slug it does not know
      // (and for a real topic with no blog yet); caching it would store an entry per
      // made-up slug. It is a cheap request, and it is the topic call that is shared.
      cacheable: (result) => result.total > 0,
    });
  };

  // One request per topic, then served from the cache: the topic routes share a
  // small per-IP rate limit with every other topic request this gateway makes. An
  // unknown topic throws and is never stored.
  const getPublicTopic = (slug) => {
    if (!isTopicSlug(slug)) return Promise.reject(topicNotFound());

    return cache.load(`topic:${slug}`, async () => {
      try {
        const payload = await requestJson(toTopicApiPath(slug));
        return normalizeTopicDetail(payload?.data ?? payload, slug);
      } catch (error) {
        if (error instanceof BackendError && !error.transient && error.status !== 404) {
          throw topicNotFound();
        }
        throw error;
      }
    });
  };

  // The visible topics, in the backend's order, from one cached request. The
  // sitemap reads this instead of asking for each topic.
  const listPublicTopics = () =>
    cache.load('topics:list', async () => {
      const payload = await requestJson('/topics');
      const records = Array.isArray(payload?.data) ? payload.data : [];
      return records.flatMap((record) => {
        const name = normalizeOptionalText(record?.name);
        const postCount = record?.post_count;
        if (!isTopicSlug(record?.slug) || !name) return [];
        if (!Number.isInteger(postCount) || postCount < 0) return [];
        return [{ slug: record.slug, name, postCount }];
      });
    });

  const listAllPublishedPosts = ({ limit = 100 } = {}) =>
    cache.load(`posts:all:${limit}`, async () => {
      const first = await listPublishedPosts({ page: 1, limit });
      const pageCount = Math.max(1, Math.ceil(first.total / first.limit));
      const pages = [first.posts];
      for (let page = 2; page <= pageCount; page += 1) {
        pages.push((await listPublishedPosts({ page, limit })).posts);
      }
      return pages.flat();
    });

  const listPublicSeries = ({ page = 1, limit = 9 } = {}) =>
    cache.load(`series:${page}:${limit}`, async () => {
      const query = new URLSearchParams({ page: String(page), limit: String(limit) });
      const payload = await requestJson(`/series?${query}`);
      const records = Array.isArray(payload?.data) ? payload.data : [];
      const items = records.flatMap((record) => {
        try {
          return [normalizeSeriesSummary(record)];
        } catch (error) {
          if (error instanceof BackendError && error.status === 404) return [];
          throw error;
        }
      });
      const pagination = payload?.pagination || {};
      return {
        items,
        page: Number(pagination.page || page),
        limit: Number(pagination.limit || limit),
        total: Number(pagination.total ?? items.length),
        totalPages: Number(pagination.total_pages ?? Math.ceil(items.length / limit)),
      };
    });

  const listAllPublicSeries = ({ limit = 50 } = {}) =>
    cache.load(`series:all:${limit}`, async () => {
      const first = await listPublicSeries({ page: 1, limit });
      const pages = [first.items];
      for (let page = 2; page <= first.totalPages; page += 1) {
        pages.push((await listPublicSeries({ page, limit })).items);
      }
      return pages.flat();
    });

  const getPublicSeries = (slug) =>
    cache.load(`series-detail:${slug}`, async () => {
      const payload = await requestJson(`/series/${encodeURIComponent(slug)}`);
      return normalizeSeries(payload?.data ?? payload);
    });

  const getAuthorProfile = (id) =>
    cache.load(`author-profile:${id}`, async () => {
      try {
        const payload = await requestJson(`/users/${encodeURIComponent(id)}/public-profile`);
        return payload?.data ?? payload;
      } catch (error) {
        if (
          error instanceof BackendError &&
          !error.transient &&
          (error.status === 400 || error.status === 404)
        ) {
          throw new BackendError('Author not found', { status: 404, transient: false });
        }
        throw error;
      }
    });

  const isAuthorNotFound = (error) => error instanceof BackendError && error.status === 404;

  // An author's id from the requested route. A decoded id is only a candidate: a
  // legacy slug whose last word happens to decode is resolved as a slug when the
  // backend has no such user.
  const resolveAuthorId = async (route) => {
    if (route.form === 'legacy-id') return route.id;
    if (route.form === 'code') {
      try {
        await getAuthorProfile(route.id);
        return route.id;
      } catch (error) {
        if (!isAuthorNotFound(error)) throw error;
      }
    }

    const slug = route.form === 'code' ? route.fallbackSlug : route.slug;
    const allPosts = await listAllPublishedPosts();
    const matchingPost = allPosts.find(
      (item) => item.author.slug === slug || legacyAuthorSlug(item.author.name) === slug,
    );
    if (!matchingPost) {
      throw new BackendError('Author not found', { status: 404, transient: false });
    }
    return String(matchingPost.author.id);
  };

  const getAuthorById = (id, { page = 1, limit = 6 } = {}) =>
    cache.load(`author:${id}:${page}:${limit}`, async () => {
      const profile = await getAuthorProfile(id);
      const authorPosts = await listAuthorPostSummaries(id, { page, limit });
      const name = normalizeOptionalText(profile?.name) || authorPosts.posts[0]?.author.name;
      if (!name) {
        throw new BackendError('Author not found', { status: 404, transient: false });
      }

      const total = authorPosts.total;
      const pageCount = Math.max(1, Math.ceil(total / limit));
      if (page > pageCount) {
        throw new BackendError('Author page not found', { status: 404, transient: false });
      }

      return {
        id: String(id),
        name,
        slug: slugifyAuthorName(name),
        path: toPublicAuthorPath(id, name),
        bio: normalizeOptionalText(profile?.bio),
        avatarUrl: normalizeOptionalText(profile?.avatar_url),
        posts: authorPosts.posts,
        page,
        limit,
        total,
      };
    });

  const resolveAuthor = async (route, options) =>
    getAuthorById(await resolveAuthorId(route), options);

  const resolvePostImageSource = (id) =>
    cache.load(`image:${id}`, async () => {
      const post = await getPublishedPost(id);
      const rawImage = extractFirstImageUrl(post.contentMarkdown);
      if (!rawImage) return undefined;

      let candidate = rawImage;
      const mediaMatch = rawImage.match(/^media:\/\/(\d+)$/);
      if (mediaMatch) {
        const payload = await requestJson('/media/resolve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ media_ids: [Number(mediaMatch[1])] }),
        });
        const data = payload?.data ?? payload;
        const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
        const resolved = items.find((item) => {
          const itemId = item?.media_id ?? item?.mediaId ?? item?.id ?? item?.token;
          return String(itemId) === mediaMatch[1];
        });
        candidate =
          resolved?.signed_url ||
          resolved?.signedUrl ||
          resolved?.presigned_url ||
          resolved?.url ||
          resolved?.media_url;
      }

      if (!candidate) return undefined;
      try {
        const url = new URL(candidate);
        if (url.protocol !== 'https:' || !config.allowedImageHosts.has(url.hostname)) {
          return undefined;
        }
        return url.toString();
      } catch {
        return undefined;
      }
    });

  return {
    getPublishedPost,
    listPublishedPosts,
    listPublishedPostSummaries,
    listAllPublishedPosts,
    listAuthorPostSummaries,
    listTagPostSummaries,
    listTopicPostSummaries,
    getPublicTopic,
    listPublicTopics,
    listPublicSeries,
    listAllPublicSeries,
    getPublicSeries,
    getAuthorById,
    resolveAuthor,
    resolvePostImageSource,
  };
};

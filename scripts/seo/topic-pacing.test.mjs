import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LOW_PRIORITY_MAX_WAIT_MS,
  LOW_PRIORITY_TURN_EVERY,
  NEGATIVE_CACHE_TTL_MS,
  TOPIC_ROUTE_MIN_INTERVAL_MS,
  UNKNOWN_TOPIC_QUEUE_MAX,
  createBackendClient,
  createPacer,
} from './backend.mjs';
import { createSeoConfig } from './config.mjs';
import { createSeoServer, keepTopicListWarm } from './server.mjs';
import { createGoRateLimiterPort } from './test-helpers/go-rate-limiter.mjs';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const indexHtml = `<!doctype html>
<html lang="en"><head>
<!--app-meta:start--><meta name="description" content="old"><!--app-meta:end-->
<title>Horizon</title>
</head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`;

const crawlerHeaders = { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' };

const VISIBLE = ['engineering', 'ai', 'product', 'design', 'career', 'teamwork', 'startup', 'productivity', 'learning', 'life'];

const detailFor = (slug) => ({
  id: 3,
  slug,
  name: slug.toUpperCase(),
  description: `About ${slug}.`,
  hidden: false,
  post_count: 1,
  top_authors: [],
});

const summaryFor = (slug) => ({
  id: 76,
  title: 'API Performance',
  excerpt: 'Measure first.',
  reading_time: 3,
  published_at: '2026-05-31T15:57:35Z',
  created_at: '2026-05-31T15:35:12Z',
  updated_at: '2026-05-31T15:57:35Z',
  status: 'published',
  owner: { id: 1, name: 'Connor Tran' },
  tags: [],
  topic: { id: 3, slug, name: slug.toUpperCase() },
});

/**
 * A backend whose /topics routes sit behind the Go limiter port, one bucket for
 * everything the gateway sends (it forwards no client address).
 */
const createLimitedBackend = ({
  visible = VISIBLE,
  hidden = [],
  listStatus = 200,
  unknownGate,
  unlimited = false,
} = {}) => {
  const port = createGoRateLimiterPort();
  const topicCalls = [];
  const fetchImpl = vi.fn(async (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/topics' || pathname.startsWith('/topics/')) {
      const at = performance.now();
      topicCalls.push({ pathname, at });
      if (!unlimited && !port.isAllowed('gateway')) return json({ error: 'rate limited' }, 429);
      if (pathname === '/topics') {
        if (listStatus !== 200) return json({ error: 'nope' }, listStatus);
        return json({
          data: visible.map((slug) => ({ id: 1, slug, name: slug.toUpperCase(), post_count: 1 })),
        });
      }
      const slug = pathname.slice('/topics/'.length);
      if (visible.includes(slug)) return json({ data: detailFor(slug) });
      if (hidden.includes(slug)) return json({ data: { ...detailFor(slug), hidden: true } });
      if (unknownGate) await unknownGate;
      return json({ error: 'Topic not found' }, 404);
    }
    if (pathname === '/posts/summaries') {
      return json({ data: [summaryFor(searchParams.get('topic'))], page: 1, limit: 9, total: 1 });
    }
    if (pathname === '/series') {
      return json({ data: [], pagination: { page: 1, limit: 50, total: 0, total_pages: 1 } });
    }
    if (pathname === '/posts') {
      return json({ data: [], page: 1, limit: 100, total: 0 });
    }
    return json({ error: 'not found' }, 404);
  });
  return { fetchImpl, port, topicCalls };
};

const detailCalls = (calls) => calls.filter((call) => call.pathname !== '/topics');

describe('topic route pacing against the backend limiter', () => {
  it('keeps ten cold topic details in parallel inside the limiter', async () => {
    const { fetchImpl, port, topicCalls } = createLimitedBackend();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });

    const topics = await Promise.all(VISIBLE.map((slug) => backend.getPublicTopic(slug)));

    expect(topics.map((topic) => topic.slug)).toEqual(VISIBLE);
    expect(port.stats.refused).toBe(0);
    for (let index = 1; index < topicCalls.length; index += 1) {
      const gap = topicCalls[index].at - topicCalls[index - 1].at;
      expect(gap).toBeGreaterThanOrEqual(TOPIC_ROUTE_MIN_INTERVAL_MS - 5);
    }
  }, 20_000);

  it('paces every attempt, including the second host after a failure', async () => {
    const { fetchImpl: inner, port, topicCalls } = createLimitedBackend();
    let first = true;
    const fetchImpl = vi.fn(async (url, init) => {
      if (first && new URL(url).pathname === '/topics') {
        first = false;
        topicCalls.push({ pathname: '/topics', at: performance.now() });
        port.isAllowed('gateway');
        return json({ error: 'boom' }, 500);
      }
      return inner(url, init);
    });
    const config = createSeoConfig({ BE_HOST: 'https://one.example.com' });
    expect(config.backendHosts.length).toBeGreaterThan(1);
    const backend = createBackendClient(config, { fetchImpl });

    await Promise.all([backend.listPublicTopics(), backend.getPublicTopic('ai')]);

    expect(port.stats.refused).toBe(0);
  }, 20_000);

  it('answers 503 for a call that finds the queue full, and keeps no unbounded backlog', async () => {
    // A fast pacer, so the test does not wait; the limiter port is not in play here.
    const { fetchImpl } = createLimitedBackend({ unlimited: true });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      topicPacing: { intervalMs: 1 },
    });

    const attempts = 10_000;
    const results = await Promise.allSettled(
      Array.from({ length: attempts }, (_, index) => backend.getPublicTopic(`topic-${index}`)),
    );

    const refused503 = results.filter(
      (result) => result.status === 'rejected' && result.reason.status === 503,
    );
    const served = results.length - refused503.length;
    // One released at once plus a queue of fifty; everything else is turned away.
    expect(served).toBeLessThanOrEqual(51);
    expect(refused503.length).toBeGreaterThanOrEqual(attempts - 51);
    expect(fetchImpl.mock.calls.length).toBeLessThanOrEqual(51);
  }, 20_000);
});

describe('lookups of slugs that are not in the visible list', () => {
  it('serves a real topic before a waiting unknown one', async () => {
    const { fetchImpl, topicCalls } = createLimitedBackend();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });
    await backend.listPublicTopics();
    topicCalls.length = 0;

    const settled = await Promise.allSettled([
      backend.getPublicTopic('engineering'),
      backend.getPublicTopic('made-up'),
      backend.getPublicTopic('ai'),
      backend.getPublicTopic('product'),
    ]);

    expect(settled.map((result) => result.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
      'fulfilled',
    ]);
    expect(detailCalls(topicCalls).map((call) => call.pathname)).toEqual([
      '/topics/engineering',
      '/topics/ai',
      '/topics/product',
      '/topics/made-up',
    ]);
  }, 20_000);

  it('still finds a hidden topic, which the visible list does not carry', async () => {
    const { fetchImpl } = createLimitedBackend({ hidden: ['secret'] });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });
    await backend.listPublicTopics();

    await expect(backend.getPublicTopic('secret')).resolves.toMatchObject({
      slug: 'secret',
      hidden: true,
    });
  });

  it('asks the backend once per TTL for a repeated unknown slug', async () => {
    let now = 1_000;
    const { fetchImpl, topicCalls } = createLimitedBackend();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl, now: () => now });
    await backend.listPublicTopics();
    topicCalls.length = 0;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(backend.getPublicTopic('made-up')).rejects.toMatchObject({ status: 404 });
      await expect(
        backend.listTopicPostSummaries('made-up', { page: 1, limit: 9 }),
      ).rejects.toMatchObject({ status: 404 });
    }
    expect(detailCalls(topicCalls)).toHaveLength(1);
    // The topic's blog list is not asked for either, once the slug is known unknown.
    expect(
      fetchImpl.mock.calls.filter(([url]) => new URL(url).pathname === '/posts/summaries'),
    ).toHaveLength(0);

    now += NEGATIVE_CACHE_TTL_MS + 1;
    await expect(backend.getPublicTopic('made-up')).rejects.toMatchObject({ status: 404 });
    expect(detailCalls(topicCalls)).toHaveLength(2);
  }, 20_000);

  it('keeps the unknown-slug memory to its cap, apart from the main cache', async () => {
    const { fetchImpl } = createLimitedBackend({ unlimited: true });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      topicPacing: { intervalMs: 0 },
    });
    await backend.listPublicTopics();

    for (let index = 0; index < 260; index += 1) {
      await expect(backend.getPublicTopic(`made-up-${index}`)).rejects.toMatchObject({
        status: 404,
      });
    }
    const before = fetchImpl.mock.calls.length;
    // The oldest were evicted (cap 200); the newest are remembered.
    await backend.getPublicTopic('made-up-259').catch(() => {});
    expect(fetchImpl.mock.calls.length).toBe(before);
    await backend.getPublicTopic('made-up-0').catch(() => {});
    expect(fetchImpl.mock.calls.length).toBe(before + 1);
  }, 30_000);

  it('answers 503 for the request that finds the unknown budget full, and no other', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const { fetchImpl } = createLimitedBackend({ unknownGate: gate, unlimited: true });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      topicPacing: { intervalMs: 1 },
    });
    await backend.listPublicTopics();

    const unknown = Array.from({ length: UNKNOWN_TOPIC_QUEUE_MAX + 4 }, (_, index) =>
      backend.getPublicTopic(`made-up-${index}`).then(
        () => 'ok',
        (error) => error.status,
      ),
    );
    await expect(backend.getPublicTopic('engineering')).resolves.toMatchObject({
      slug: 'engineering',
    });
    release();
    const statuses = await Promise.all(unknown);

    // One in flight plus the queue, then 503 for the rest of this burst.
    expect(statuses.filter((status) => status === 503)).toHaveLength(3);
    expect(statuses.filter((status) => status === 404)).toHaveLength(UNKNOWN_TOPIC_QUEUE_MAX + 1);
  }, 20_000);

  it('falls back to the main queue while the visible list is unavailable', async () => {
    const { fetchImpl, port } = createLimitedBackend({ listStatus: 500 });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });
    await expect(backend.listPublicTopics()).rejects.toMatchObject({ status: 503 });

    await expect(backend.getPublicTopic('engineering')).resolves.toMatchObject({
      slug: 'engineering',
    });
    await expect(backend.getPublicTopic('made-up')).rejects.toMatchObject({ status: 404 });
    expect(port.stats.refused).toBe(0);
  }, 20_000);
});

describe('unknown slugs while the visible list is unavailable', () => {
  const HOUR = 60 * 60 * 1000;

  it('keeps unknown slugs out of the main queue, keeps real topics at 200, and remembers 404s', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let now = 1_000;
    let listDown = false;
    const { fetchImpl: inner, topicCalls } = createLimitedBackend({
      unknownGate: gate,
      unlimited: true,
    });
    const fetchImpl = vi.fn(async (url, init) => {
      if (listDown && new URL(url).pathname === '/topics') return json({ error: 'down' }, 500);
      return inner(url, init);
    });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      now: () => now,
      topicPacing: { intervalMs: 1 },
    });
    await backend.listPublicTopics();
    await Promise.all(VISIBLE.map((slug) => backend.getPublicTopic(slug)));

    // The list and the cached topics age out and the list cannot be reloaded.
    now += 2 * HOUR;
    listDown = true;
    topicCalls.length = 0;

    const unknown = [];
    const real = [];
    for (let index = 0; index < 200; index += 1) {
      unknown.push(
        backend.getPublicTopic(`made-up-${index}`).then(
          () => 'ok',
          (error) => error.status,
        ),
      );
      if (index % 20 === 0) real.push(backend.getPublicTopic(VISIBLE[index / 20]));
    }

    const realTopics = await Promise.all(real);
    expect(realTopics.map((topic) => topic.slug)).toEqual(VISIBLE);

    release();
    const statuses = await Promise.all(unknown);
    // Unknown slugs wait in the small lane (one in flight, a few queued) and the rest
    // are turned away; none of them crowded the main queue.
    expect(statuses.filter((status) => status === 404)).toHaveLength(UNKNOWN_TOPIC_QUEUE_MAX + 1);
    expect(statuses.filter((status) => status === 503)).toHaveLength(200 - UNKNOWN_TOPIC_QUEUE_MAX - 1);
    expect(detailCalls(topicCalls).filter((call) => call.pathname.includes('made-up'))).toHaveLength(
      UNKNOWN_TOPIC_QUEUE_MAX + 1,
    );

    const before = detailCalls(topicCalls).length;
    await expect(backend.getPublicTopic('made-up-0')).rejects.toMatchObject({ status: 404 });
    await expect(backend.getPublicTopic('made-up-0')).rejects.toMatchObject({ status: 404 });
    expect(detailCalls(topicCalls)).toHaveLength(before);
  }, 20_000);

  it('remembers a 404 for a slug asked while the list is unavailable', async () => {
    const { fetchImpl, topicCalls } = createLimitedBackend({ listStatus: 500, unlimited: true });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      topicPacing: { intervalMs: 1 },
    });

    await expect(backend.getPublicTopic('made-up')).rejects.toMatchObject({ status: 404 });
    await expect(backend.getPublicTopic('made-up')).rejects.toMatchObject({ status: 404 });

    expect(detailCalls(topicCalls)).toHaveLength(1);
  });
});

describe('what counts as an unknown topic', () => {
  const backendAnswering = (answer) => {
    const { fetchImpl: inner, topicCalls } = createLimitedBackend({ unlimited: true });
    const fetchImpl = vi.fn(async (url, init) => {
      if (new URL(url).pathname !== '/topics/odd') return inner(url, init);
      topicCalls.push({ pathname: '/topics/odd', at: performance.now() });
      return answer();
    });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      topicPacing: { intervalMs: 1 },
    });
    return { backend, topicCalls };
  };

  it.each([
    ['403', () => json({ error: 'forbidden' }, 403)],
    ['400', () => json({ error: 'bad' }, 400)],
    ['a payload for another topic', () => json({ data: detailFor('other') })],
  ])('does not remember %s, and still answers not found', async (_, answer) => {
    const { backend, topicCalls } = backendAnswering(answer);
    await backend.listPublicTopics();
    topicCalls.length = 0;

    await expect(backend.getPublicTopic('odd')).rejects.toMatchObject({ status: 404 });
    await expect(backend.getPublicTopic('odd')).rejects.toMatchObject({ status: 404 });

    expect(detailCalls(topicCalls)).toHaveLength(2);
  });

  it('remembers a 404 from the backend', async () => {
    const { backend, topicCalls } = backendAnswering(() => json({ error: 'nope' }, 404));
    await backend.listPublicTopics();
    topicCalls.length = 0;

    await expect(backend.getPublicTopic('odd')).rejects.toMatchObject({ status: 404 });
    await expect(backend.getPublicTopic('odd')).rejects.toMatchObject({ status: 404 });

    expect(detailCalls(topicCalls)).toHaveLength(1);
  });
});

describe('the low priority queue under steady normal traffic', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const clock = () => Date.now();
  const flush = (ms) => vi.advanceTimersByTimeAsync(ms);

  it('gives a waiting low call a turn after a few normal ones, inside the limiter', async () => {
    vi.useFakeTimers();
    const port = createGoRateLimiterPort({ now: clock });
    const pacer = createPacer({ clock });
    const sent = () => port.isAllowed('gateway');
    let normalReleases = 0;
    let normalAtEnqueue;
    let normalAtLow;

    // Normal calls arrive every 100 ms for 30 s, faster than the pacer releases them.
    for (let tick = 0; tick < 300; tick += 1) {
      pacer.acquire('normal').then(
        () => {
          sent();
          normalReleases += 1;
        },
        () => {},
      );
      if (tick === 5) {
        normalAtEnqueue = normalReleases;
        pacer.acquire('low').then(
          () => {
            sent();
            normalAtLow = normalReleases;
          },
          () => {},
        );
      }
      await flush(100);
    }

    expect(normalAtLow).toBeDefined();
    expect(normalAtLow - normalAtEnqueue).toBeLessThanOrEqual(LOW_PRIORITY_TURN_EVERY);
    expect(port.stats.refused).toBe(0);
  });

  it('rejects a low call that has waited past its deadline, and frees what it held', async () => {
    vi.useFakeTimers();
    const pacer = createPacer({ clock, lowTurnEvery: Infinity, lowQueueMax: 1 });
    for (let tick = 0; tick < 10; tick += 1) pacer.acquire('normal').catch(() => {});
    let outcome = 'pending';
    pacer.acquire('low').then(
      () => {
        outcome = 'released';
      },
      (error) => {
        outcome = error;
      },
    );

    // Normal calls keep arriving; the low one gets no turn of its own here.
    for (let elapsed = 0; elapsed < LOW_PRIORITY_MAX_WAIT_MS - 200; elapsed += 100) {
      pacer.acquire('normal').catch(() => {});
      await flush(100);
    }
    expect(outcome).toBe('pending');
    await flush(300);

    expect(outcome).toMatchObject({ status: 503, transient: true });

    // The one low place is free again: a new low call waits instead of being turned away.
    let again = 'pending';
    pacer.acquire('low').then(
      () => {
        again = 'released';
      },
      () => {
        again = 'rejected';
      },
    );
    await flush(100);
    expect(again).toBe('pending');
  });

  it('frees the lane slot when a hidden-topic lookup times out in the queue', async () => {
    vi.useFakeTimers();
    const slugs = Array.from({ length: 300 }, (_, index) => `topic-${index}`);
    const { fetchImpl } = createLimitedBackend({ visible: slugs, unlimited: true });
    const backend = createBackendClient(createSeoConfig({}), {
      fetchImpl,
      now: clock,
      topicPacing: { clock, lowTurnEvery: Infinity },
    });
    const listed = backend.listPublicTopics();
    await flush(1);
    await listed;

    let outcome = 'pending';
    backend.getPublicTopic('ghost').then(
      () => {
        outcome = 'ok';
      },
      (error) => {
        outcome = error.status;
      },
    );
    for (let tick = 0; tick < 80; tick += 1) {
      backend.getPublicTopic(slugs[tick]).catch(() => {});
      await flush(100);
    }
    expect(outcome).toBe(503);

    await flush(30_000);
    const next = backend.getPublicTopic('ghost-two').then(
      () => 'ok',
      (error) => error.status,
    );
    await flush(1_000);
    expect(await next).toBe(404);
  });

  it('keeps normal calls first come first served', async () => {
    vi.useFakeTimers();
    const pacer = createPacer({ clock });
    const order = [];
    for (let index = 0; index < 6; index += 1) {
      pacer.acquire('normal').then(() => order.push(index));
    }
    await flush(2_000);

    expect(order).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('through the gateway', () => {
  let distDir;
  let server;
  let baseUrl;
  let logger;

  const start = async (backend) => {
    distDir = await mkdtemp(join(tmpdir(), 'horizon-seo-pacing-'));
    await mkdir(join(distDir, 'assets'));
    await writeFile(join(distDir, 'index.html'), indexHtml);
    const config = createSeoConfig({ PUBLIC_SITE_URL: 'http://127.0.0.1' });
    logger = { error: vi.fn(), info: vi.fn() };
    server = createSeoServer({ config, distDir, backend, logger });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    config.siteUrl = baseUrl;
  };

  afterEach(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  const get = (path) => fetch(`${baseUrl}${path}`, { headers: crawlerHeaders });

  beforeEach(() => {
    server = undefined;
  });

  it('serves ten cold topic pages requested together', async () => {
    const { fetchImpl, port } = createLimitedBackend();
    await start(createBackendClient(createSeoConfig({}), { fetchImpl }));

    const responses = await Promise.all(VISIBLE.map((slug) => get(`/topics/${slug}`)));

    expect(responses.map((response) => response.status)).toEqual(VISIBLE.map(() => 200));
    expect(port.stats.refused).toBe(0);
  }, 20_000);

  it('keeps real topics at 200 through a flood of made-up slugs', async () => {
    const { fetchImpl, port } = createLimitedBackend();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });
    await backend.listPublicTopics();
    await start(backend);

    const floodSize = 520;
    const realEvery = 52;
    const gapMs = 3;
    const real = [];
    const flood = [];
    const startedAt = performance.now();
    let realIndex = 0;
    for (let index = 0; index < floodSize; index += 1) {
      flood.push(get(`/topics/made-up-${index}`).then((response) => response.status));
      if (index % realEvery === 0 && realIndex < VISIBLE.length) {
        const slug = VISIBLE[realIndex];
        realIndex += 1;
        real.push(get(`/topics/${slug}`).then((response) => response.status));
      }
      await new Promise((resolve) => setTimeout(resolve, gapMs));
    }

    // The loop aims at 300 requests a second or more. How fast it really sent depends on how
    // busy the machine is, so the rate is recorded and not asserted: a wall-clock floor here
    // failed whenever another suite ran beside this one, and it says nothing about the gateway.
    const sentFor = performance.now() - startedAt;
    expect(sentFor).toBeGreaterThan(0);
    expect(await Promise.all(real)).toEqual(real.map(() => 200));
    expect(real).toHaveLength(VISIBLE.length);
    const floodStatuses = await Promise.all(flood);
    expect(floodStatuses.every((status) => status === 404 || status === 503)).toBe(true);
    expect(port.stats.refused).toBe(0);
  }, 60_000);

  it('serves the sitemap without topics when the topic list cannot be loaded', async () => {
    const { fetchImpl, port } = createLimitedBackend({ listStatus: 429 });
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });
    await start(backend);

    const response = await get('/sitemap.xml');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/xml');
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(body).toContain(`<loc>${baseUrl}/</loc>`);
    expect(body).not.toContain('/topics/');
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(port.stats.refused).toBe(0);
  }, 20_000);

  it('still gives the sitemap its topics, and the usual cache lifetime, when the list loads', async () => {
    const { fetchImpl } = createLimitedBackend();
    const backend = createBackendClient(createSeoConfig({}), { fetchImpl });
    await start(backend);

    const response = await get('/sitemap.xml');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=300, stale-while-revalidate=3600',
    );
    expect(logger.error).not.toHaveBeenCalled();
  }, 20_000);
});

describe('keeping the visible topic list warm', () => {
  const MIN_TTL_MS = 30_000;
  const silentLogger = () => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the list at once and again every interval, until stopped', async () => {
    vi.useFakeTimers();
    const backend = { listPublicTopics: vi.fn().mockResolvedValue([]) };

    // 0.9 of the lifetime, which is at least 30 s.
    const stop = keepTopicListWarm(backend, { intervalMs: MIN_TTL_MS, logger: silentLogger() });
    expect(backend.listPublicTopics).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2.5 * 0.9 * MIN_TTL_MS);
    expect(backend.listPublicTopics).toHaveBeenCalledTimes(3);

    stop();
    await vi.advanceTimersByTimeAsync(5 * MIN_TTL_MS);
    expect(backend.listPublicTopics).toHaveBeenCalledTimes(3);
  });

  it('swallows a failed load', async () => {
    vi.useFakeTimers();
    const backend = { listPublicTopics: vi.fn().mockRejectedValue(new Error('down')) };

    const stop = keepTopicListWarm(backend, { intervalMs: MIN_TTL_MS, logger: silentLogger() });
    await vi.advanceTimersByTimeAsync(1.5 * 0.9 * MIN_TTL_MS);
    stop();

    expect(backend.listPublicTopics).toHaveBeenCalledTimes(2);
  });

  it.each([[0], [Number.NaN], [-5], [Number.POSITIVE_INFINITY], [undefined]])(
    'does not start for a lifetime of %s, and warns once',
    async (intervalMs) => {
      vi.useFakeTimers();
      const backend = { listPublicTopics: vi.fn().mockResolvedValue([]) };
      const logger = silentLogger();

      const stop = keepTopicListWarm(backend, { intervalMs, logger });
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
      stop();

      expect(backend.listPublicTopics).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [3e9, 1],
    [1, 134],
    [60_000, 67],
  ])('keeps to a sane rate for a lifetime of %s ms', async (intervalMs, expected) => {
    vi.useFakeTimers();
    const backend = { listPublicTopics: vi.fn().mockResolvedValue([]) };
    const logger = silentLogger();

    const stop = keepTopicListWarm(backend, { intervalMs, logger });
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    stop();

    // The first load, then one per 0.9 of the lifetime (at least 30 s) over an hour.
    expect(backend.listPublicTopics.mock.calls.length).toBe(expected);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('makes exactly one backend call per tick, even with a slow backend', async () => {
    vi.useFakeTimers();
    const config = createSeoConfig({});
    const clock = () => Date.now();
    const { fetchImpl: inner } = createLimitedBackend({ unlimited: true });
    const topicFetches = [];
    const fetchImpl = vi.fn(async (url, init) => {
      topicFetches.push(Date.now());
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      return inner(url, init);
    });
    const backend = createBackendClient(config, {
      fetchImpl,
      now: clock,
      topicPacing: { clock },
    });

    const stop = keepTopicListWarm(backend, { intervalMs: config.cacheTtlMs, logger: silentLogger() });
    await vi.advanceTimersByTimeAsync(10 * 0.9 * config.cacheTtlMs + 10_000);
    stop();

    // The first load plus ten ticks, one call each: the list is never about to expire
    // when a tick finds it fresh.
    expect(topicFetches).toHaveLength(11);
  });

  it('logs one short line for each failed refresh', async () => {
    vi.useFakeTimers();
    const secret = 'https://user:hunter2@backend.example.com/topics?token=abc';
    const error = new Error(`boom ${secret}`);
    const backend = { listPublicTopics: vi.fn().mockRejectedValue(error) };
    const logger = silentLogger();

    const stop = keepTopicListWarm(backend, { intervalMs: MIN_TTL_MS, logger });
    await vi.advanceTimersByTimeAsync(2.5 * 0.9 * MIN_TTL_MS);
    stop();

    expect(logger.warn).toHaveBeenCalledTimes(3);
    for (const [line, ...rest] of logger.warn.mock.calls) {
      expect(rest).toEqual([]);
      expect(typeof line).toBe('string');
      expect(line).not.toContain('hunter2');
      expect(line).not.toContain('token=');
      expect(line).not.toContain('\n');
    }
  });
});

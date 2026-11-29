/**
 * A line-for-line port of the backend's per-IP limiter, for tests only:
 * `middleware/ratelimit.go` `RateLimiter.isAllowed` (e1-be worktree), wired as
 * `RateLimitMiddleware(100*time.Millisecond, 5)` on `/topics` and `/topics/:slug`
 * (`views/topic_views.go` RegisterRoutes). Cleanup of idle visitors is left out:
 * a cleaned-up visitor is treated like a new one, which is what a gap longer than
 * the rate already does.
 *
 * `now` is in milliseconds. A request is refused when `burst` requests have each
 * arrived less than `rateMs` after the one before it, and a refused request does
 * not move `lastSeen`.
 */
export const createGoRateLimiterPort = ({ rateMs = 100, burst = 5, now = () => performance.now() } = {}) => {
  const visitors = new Map();
  const stats = { allowed: 0, refused: 0 };

  const isAllowed = (ip) => {
    const at = now();
    const visitor = visitors.get(ip);
    if (!visitor) {
      visitors.set(ip, { lastSeen: at, requests: 1 });
      stats.allowed += 1;
      return true;
    }

    if (at - visitor.lastSeen < rateMs) {
      if (visitor.requests >= burst) {
        stats.refused += 1;
        return false;
      }
      visitor.requests += 1;
    } else {
      visitor.requests = 1;
    }

    visitor.lastSeen = at;
    stats.allowed += 1;
    return true;
  };

  return { isAllowed, stats };
};

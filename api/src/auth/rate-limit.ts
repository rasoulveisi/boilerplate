/**
 * Lightweight in-memory rate limiter for auth endpoints.
 * Buckets live for the lifetime of the Worker isolate (typically minutes).
 * Good enough for Cloudflare Workers — no KV overhead.
 */

const AUTH_WINDOW_MS = 60_000;   // 1 minute
const AUTH_MAX_ATTEMPTS = 5;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const authBuckets = new Map<string, RateLimitBucket>();

/**
 * Returns a Response if the IP has exceeded the limit, null otherwise.
 * Call before any DB work in login/register/refresh routes.
 */
export function checkAuthRateLimit(
  request: Request,
  routeKey: string,
): { limited: boolean; retryAfter?: number } {
  const now = Date.now();
  const ip = getClientIp(request);
  const key = `${routeKey}:${ip}`;

  const existing = authBuckets.get(key);
  const bucket =
    existing && existing.resetAt > now
      ? existing
      : { count: 0, resetAt: now + AUTH_WINDOW_MS };

  bucket.count += 1;
  authBuckets.set(key, bucket);
  pruneExpiredBuckets(now);

  if (bucket.count <= AUTH_MAX_ATTEMPTS) {
    return { limited: false };
  }

  return { limited: true, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp;
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function pruneExpiredBuckets(now: number): void {
  if (authBuckets.size < 1_000) return;
  for (const [key, bucket] of authBuckets) {
    if (bucket.resetAt <= now) authBuckets.delete(key);
  }
}

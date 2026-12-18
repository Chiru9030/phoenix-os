import { logEvent } from './logger';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  backend: 'upstash' | 'memory';
}

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const MAX_MEMORY_BUCKETS = 10_000;
const buckets = new Map<string, MemoryBucket>();

function envInt(name: string, fallback: number, min: number, max: number): number {
  const raw = Number.parseInt(process.env[name] ?? '', 10);
  if (!Number.isFinite(raw) || raw < min) return fallback;
  return Math.min(raw, max);
}

function pruneExpired(now: number): void {
  if (buckets.size < MAX_MEMORY_BUCKETS) return;
  for (const [k, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(k);
  }
  while (buckets.size >= MAX_MEMORY_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function clientIpFromRequest(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown';
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function checkMemoryRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  pruneExpired(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, limit, remaining: Math.max(0, limit - 1), resetAt, backend: 'memory' };
  }
  existing.count += 1;
  const remaining = Math.max(0, limit - existing.count);
  return {
    allowed: existing.count <= limit,
    limit,
    remaining,
    resetAt: existing.resetAt,
    backend: 'memory',
  };
}

export function resolveRedisConfig(env: Record<string, string | undefined> = process.env): {
  url: string;
  token: string;
  source: 'upstash' | 'vercel_kv' | 'none';
} {
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) return { url: upstashUrl, token: upstashToken, source: 'upstash' };

  const kvUrl = env.KV_REST_API_URL?.trim();
  const kvToken = env.KV_REST_API_TOKEN?.trim();
  if (kvUrl && kvToken) return { url: kvUrl, token: kvToken, source: 'vercel_kv' };

  return { url: '', token: '', source: 'none' };
}

/**
 * Checks per-identity API rate limits using Upstash / Vercel KV Redis REST pipeline when configured,
 * falling back cleanly to a bounded in-memory fixed-window limiter.
 */
export async function checkRateLimit(
  identity: string,
  opts: { limit?: number; windowSec?: number; fetchImpl?: typeof fetch; now?: number } = {},
): Promise<RateLimitResult> {
  const limit = opts.limit ?? envInt('RATE_LIMIT_MAX', 60, 1, 10_000);
  const windowSec = opts.windowSec ?? envInt('RATE_LIMIT_WINDOW_SEC', 60, 1, 3600);
  const now = opts.now ?? Date.now();
  const windowBucket = Math.floor(now / (windowSec * 1000));
  const key = `phoenix:rl:${identity}:${windowBucket}`;
  const resetAt = (windowBucket + 1) * windowSec * 1000;

  const { url: restUrl, token: restToken } = resolveRedisConfig();
  const fetchFn = opts.fetchImpl ?? fetch;

  if (restUrl && restToken) {
    try {
      const endpoint = `${restUrl.replace(/\/+$/, '')}/pipeline`;
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${restToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, windowSec + 5, 'NX'],
        ]),
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: unknown }>;
        const count = Number(data?.[0]?.result ?? 1);
        if (Number.isFinite(count) && count >= 1) {
          return {
            allowed: count <= limit,
            limit,
            remaining: Math.max(0, limit - count),
            resetAt,
            backend: 'upstash',
          };
        }
      } else {
        logEvent('warn', 'rate_limit_upstash_http_error', { status: res.status });
      }
    } catch (err) {
      logEvent('warn', 'rate_limit_upstash_fallback', {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return checkMemoryRateLimit(key, limit, windowSec * 1000, now);
}

export function resetMemoryRateLimitStore(): void {
  buckets.clear();
}

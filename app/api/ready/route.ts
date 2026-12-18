import { NextResponse } from 'next/server';
import { adminConfigured, supabaseAnonKey, supabaseConfigured, supabaseUrl } from '@/lib/env';
import { dungeonMaster } from '@/lib/server/dm';
import { resolveRedisConfig } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

async function probeSupabaseRest(url: string, key: string): Promise<boolean> {
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/`, {
      method: 'HEAD',
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(1500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function probeUpstash(url: string, token: string): Promise<'ok' | 'degraded'> {
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/ping`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(1200),
    });
    return res.ok ? 'ok' : 'degraded';
  } catch {
    return 'degraded';
  }
}

/** Readiness probe verifying mandatory Supabase auth/db reachability and optional integrations. */
export async function GET() {
  const supabase = supabaseConfigured();
  const serviceRole = adminConfigured();
  const supabaseEndpoint = supabaseUrl();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || supabaseAnonKey();
  const redis = resolveRedisConfig();

  const [dbReachable, redisStatus] = await Promise.all([
    supabase && serviceRole ? probeSupabaseRest(supabaseEndpoint, serviceKey) : Promise.resolve(false),
    redis.url && redis.token ? probeUpstash(redis.url, redis.token) : Promise.resolve('memory' as const),
  ]);

  const dm = dungeonMaster();
  const ready = supabase && serviceRole && dbReachable;
  return NextResponse.json(
    {
      status: ready ? 'ready' : !supabase || !serviceRole ? 'not_configured' : 'degraded',
      supabase,
      serviceRole,
      database: dbReachable ? 'ok' : 'unreachable',
      rateLimiter: redis.url && redis.token ? (redisStatus === 'ok' ? 'redis' : 'redis:degraded') : 'memory',
      dungeonMaster: dm.name,
      aiTelemetry: dm.telemetry,
    },
    { status: ready ? 200 : 503 },
  );
}

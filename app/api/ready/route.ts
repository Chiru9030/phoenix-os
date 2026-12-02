import { NextResponse } from 'next/server';
import { adminConfigured, supabaseAnonKey, supabaseConfigured, supabaseUrl } from '@/lib/env';
import { getDungeonMaster } from '@/lib/ai/hybrid';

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

async function probeCombatEngine(url: string): Promise<'remote' | 'degraded'> {
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/api/v1/combat/status`, {
      signal: AbortSignal.timeout(1200),
    });
    return res.ok ? 'remote' : 'degraded';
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
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  const combatUrl = process.env.COMBAT_ENGINE_URL?.trim() || '';

  const [dbReachable, upstashStatus, combatEngine] = await Promise.all([
    supabase && serviceRole ? probeSupabaseRest(supabaseEndpoint, serviceKey) : Promise.resolve(false),
    upstashUrl && upstashToken ? probeUpstash(upstashUrl, upstashToken) : Promise.resolve('memory' as const),
    combatUrl ? probeCombatEngine(combatUrl) : Promise.resolve('local' as const),
  ]);

  const ready = supabase && serviceRole && dbReachable;
  return NextResponse.json(
    {
      status: ready ? 'ready' : !supabase || !serviceRole ? 'not_configured' : 'degraded',
      supabase,
      serviceRole,
      database: dbReachable ? 'ok' : 'unreachable',
      rateLimiter: upstashUrl && upstashToken ? `upstash:${upstashStatus}` : 'memory',
      combatEngine,
      dungeonMaster: getDungeonMaster().name,
    },
    { status: ready ? 200 : 503 },
  );
}

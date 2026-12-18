import 'server-only';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import type { z, ZodType } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { admin } from '@/lib/supabase/admin';
import { adminConfigured, supabaseConfigured } from '@/lib/env';
import type { HybridDungeonMaster } from '@/lib/ai/hybrid';
import { dungeonMaster } from './dm';
import { ensureProfile, loadPlayer, type Player } from './player';
import { HttpError, type Db } from './util';
import { logEvent } from './logger';
import { checkRateLimit, clientIpFromRequest } from './rate-limit';
import { extractBearerToken, shouldEnforceCsrfOrigin } from './auth-request';

export interface ApiCtx {
  req: Request;
  user: { id: string; email?: string | null };
  db: Db;
  p: Player;
  dm: HybridDungeonMaster;
  timeDb: <T>(fn: () => Promise<T>) => Promise<T>;
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch (err) {
    logEvent('warn', 'api_invalid_origin', { origin: origin.slice(0, 64), err: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

export interface ApiOptions {
  player?: boolean;
  rateLimit?: { scope?: string; limit?: number; windowSec?: number };
}

/** Wraps a route handler: config check → auth (Bearer JWT or SSR Cookie + CSRF origin) → rate limit → player load → error mapping. */
export function api(fn: (c: ApiCtx) => Promise<unknown>, opts: ApiOptions = {}) {
  const needsPlayer = opts.player !== false;
  return async (req: Request): Promise<Response> => {
    const startMs = Date.now();
    const path = new URL(req.url).pathname;
    let userId: string | undefined;
    try {
      if (!supabaseConfigured() || !adminConfigured()) throw new HttpError(503, 'The server is not configured yet. See /setup.');

      const authStart = Date.now();
      const rawAuth = req.headers.get('authorization');
      const bearerToken = extractBearerToken(rawAuth);
      if (rawAuth && !bearerToken) throw new HttpError(401, 'Unauthorized');

      const db = admin();
      let user: { id: string; email?: string | null } | null = null;
      if (bearerToken) {
        const { data, error } = await db.auth.getUser(bearerToken);
        if (error || !data.user) throw new HttpError(401, 'Unauthorized');
        user = data.user;
      } else {
        const origin = req.headers.get('origin');
        const hostRaw = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
        const host = hostRaw?.split(',')[0]?.trim();
        if (shouldEnforceCsrfOrigin({ method: req.method, hasValidBearer: false }) && origin && host) {
          const parsedHost = originHost(origin);
          if (!parsedHost || parsedHost !== host) throw new HttpError(403, 'Cross-origin request blocked.');
        }
        const supabase = await createClient();
        const { data } = await supabase.auth.getUser();
        user = data.user;
      }
      if (!user) throw new HttpError(401, 'Please sign in.');
      userId = user.id;
      const authMs = Date.now() - authStart;

      const rlKey = opts.rateLimit?.scope ? `${opts.rateLimit.scope}:user:${user.id}` : `user:${user.id}`;
      const rl = await checkRateLimit(rlKey, {
        limit: opts.rateLimit?.limit,
        windowSec: opts.rateLimit?.windowSec,
      });
      if (!rl.allowed) {
        logEvent('warn', 'api_rate_limited', { path, method: req.method, userId: user.id, backend: rl.backend });
        return NextResponse.json(
          { error: 'Too many requests. Please slow down and try again shortly.' },
          {
            status: 429,
            headers: {
              'Retry-After': String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))),
              'X-RateLimit-Limit': String(rl.limit),
              'X-RateLimit-Remaining': String(rl.remaining),
              'X-RateLimit-Reset': String(Math.ceil(rl.resetAt / 1000)),
            },
          },
        );
      }

      const playerStart = Date.now();
      let p = await loadPlayer(db, user.id);
      if (!p) {
        await ensureProfile(db, user);
        if (needsPlayer) throw new HttpError(409, 'Create your character first.');
      }
      if (needsPlayer && !p!.character.onboarded) throw new HttpError(409, 'Create your character first.');
      const playerMs = Date.now() - playerStart;

      let dbStepsMs = 0;
      const timeDb = async <T>(work: () => Promise<T>): Promise<T> => {
        const t0 = Date.now();
        try {
          return await work();
        } finally {
          dbStepsMs += Date.now() - t0;
        }
      };

      const out = await fn({ req, user, db, p: p as Player, dm: dungeonMaster(), timeDb });
      const totalMs = Date.now() - startMs;
      const serverTiming = `total;dur=${totalMs}, auth;dur=${authMs}, player;dur=${playerMs}, dbSteps;dur=${dbStepsMs}`;
      logEvent('info', 'api_request', {
        path,
        method: req.method,
        userId: user.id,
        status: 200,
        authMode: bearerToken ? 'bearer' : 'cookie',
        durationMs: totalMs,
        authMs,
        playerMs,
        dbStepsMs,
      });
      return NextResponse.json(out ?? { ok: true }, {
        headers: {
          'X-RateLimit-Limit': String(rl.limit),
          'X-RateLimit-Remaining': String(rl.remaining),
          'X-RateLimit-Reset': String(Math.ceil(rl.resetAt / 1000)),
          'Server-Timing': serverTiming,
        },
      });
    } catch (e) {
      logEvent(e instanceof HttpError && e.status < 500 ? 'warn' : 'error', 'api_error', {
        path,
        method: req.method,
        userId,
        status: e instanceof HttpError ? e.status : 500,
        durationMs: Date.now() - startMs,
        error: e instanceof Error ? e.message : String(e),
      });
      return fail(e);
    }
  };
}
export async function body<S extends ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch (err) {
    logEvent('warn', 'api_invalid_json', { err: err instanceof Error ? err.message : String(err) });
    throw new HttpError(400, 'Invalid JSON body.');
  }
  const r = schema.safeParse(json);
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message ?? 'Invalid request.');
  return r.data;
}
export function fail(e: unknown): Response {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  logEvent('error', 'api_unhandled_error', { error: e instanceof Error ? e.message : String(e) });
  Sentry.captureException(e); // no-op unless a DSN is configured
  return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
}
export function queryId(req: Request): string {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Missing or invalid id.');
  return id;
}

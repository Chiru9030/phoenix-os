import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TAGS } from '@/lib/game/rewards';
import { getDungeonMaster, HybridDungeonMaster } from '@/lib/ai/hybrid';
import { cronAuthorized } from '@/lib/server/cron';
import { logEvent } from '@/lib/server/logger';
import { checkRateLimit, resetMemoryRateLimitStore } from '@/lib/server/rate-limit';
import { resolveBossDamage } from '@/lib/server/quests';

const savedEnv = { ...process.env };

beforeEach(() => {
  resetMemoryRateLimitStore();
});

afterEach(() => {
  process.env = { ...savedEnv };
  resetMemoryRateLimitStore();
});

test('getDungeonMaster defaults Gemini to quota-friendly gemini-3.5-flash-lite', async () => {
  let capturedModel = '';
  const fakeFetch: typeof fetch = async (_url, init) => {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
    capturedModel = parsed.model ?? '';
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Stay consistent today.' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const dm = getDungeonMaster({ GEMINI_API_KEY: 'dummy-gemini-key' }, fakeFetch);
  assert.equal(dm.name, 'hybrid(llm:gemini → offline)');
  await dm.coach(
    {
      characterName: 'Hero',
      level: 4,
      stats: {
        strength: 2, intelligence: 2, wisdom: 2, discipline: 3, charisma: 1,
        health: 2, creativity: 1, coding_skill: 4, communication: 1, finance: 1,
      },
      campaignName: 'Placement',
      currentStreak: 3,
      activeBossName: 'Hydra',
      pendingQuestTitles: ['Build API'],
      completedToday: 1,
      weakestStat: 'strength',
    },
    [],
    'Give me one focus tip.',
  );
  assert.equal(capturedModel, 'gemini-3.5-flash-lite');
});

test('cronAuthorized uses constant-time digest and rejects missing/wrong bearer tokens', () => {
  process.env.CRON_SECRET = 'super-cron-secret-value';
  assert.equal(cronAuthorized(new Request('http://localhost/api/cron/morning')), false);
  assert.equal(
    cronAuthorized(new Request('http://localhost/api/cron/morning', { headers: { Authorization: 'Bearer wrong' } })),
    false,
  );
  assert.equal(
    cronAuthorized(new Request('http://localhost/api/cron/morning', { headers: { Authorization: 'Bearer super-cron-secret-value' } })),
    true,
  );
});

test('checkRateLimit enforces in-memory fixed-window limits when Upstash is unconfigured', async () => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const fixedNow = 1_700_000_000_000;

  const r1 = await checkRateLimit('user-1:10.0.0.1', { limit: 2, windowSec: 60, now: fixedNow });
  const r2 = await checkRateLimit('user-1:10.0.0.1', { limit: 2, windowSec: 60, now: fixedNow + 100 });
  const r3 = await checkRateLimit('user-1:10.0.0.1', { limit: 2, windowSec: 60, now: fixedNow + 200 });

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r1.backend, 'memory');
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.equal(r3.remaining, 0);
});

test('checkRateLimit uses Upstash REST pipeline when configured and falls back cleanly on error', async () => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example-upstash.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'upstash-token';

  const okFetch: typeof fetch = async () =>
    new Response(JSON.stringify([{ result: 3 }, { result: 1 }]), { status: 200 });
  const upstashRes = await checkRateLimit('user-2:1.2.3.4', { limit: 2, windowSec: 60, fetchImpl: okFetch, now: 1_700_000_000_000 });
  assert.equal(upstashRes.backend, 'upstash');
  assert.equal(upstashRes.allowed, false);

  const failFetch: typeof fetch = async () => {
    throw new Error('network error');
  };
  const fallbackRes = await checkRateLimit('user-2:1.2.3.4', { limit: 2, windowSec: 60, fetchImpl: failFetch, now: 1_700_000_000_000 });
  assert.equal(fallbackRes.backend, 'memory');
  assert.equal(fallbackRes.allowed, true);
});

test('logEvent emits structured JSON telemetry with ISO timestamp and omits undefined fields', () => {
  const rec = logEvent('info', 'unit_test_event', { requestId: 'req-123', omitted: undefined });
  assert.equal(rec.level, 'info');
  assert.equal(rec.service, 'phoenix-os');
  assert.equal(rec.event, 'unit_test_event');
  assert.equal(rec.requestId, 'req-123');
  assert.equal('omitted' in rec, false);
  assert.ok(Date.parse(rec.ts) > 0);
});

test('HybridDungeonMaster.generateCustomQuests uses LLM when configured and falls back cleanly with valid tags', async () => {
  const aiPayload = {
    quests: [
      { type: 'main', title: 'Deploy Auth Gateway', description: 'Configure PKCE callback and test RLS.', tags: ['deep_work', 'invalid_tag'] },
      { type: 'side', title: 'Write Unit Tests', description: 'Verify rate limiter fallback.', tags: ['coding_practice'] },
      { type: 'daily_challenge', title: 'Focused Hour', description: 'Zero notifications for 60 minutes.', tags: ['meditation'] },
    ],
  };
  const llmDm = getDungeonMaster({ GEMINI_API_KEY: 'dummy-gemini-key' }, async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(aiPayload) } }] }), { status: 200 }),
  );
  const ctx = {
    characterName: 'Hero',
    level: 3,
    stats: { strength: 1, intelligence: 2, wisdom: 1, discipline: 3, charisma: 1, health: 1, creativity: 1, coding_skill: 4, communication: 1, finance: 1 },
    difficulty: 'normal' as const,
    campaignName: 'Placement',
  };

  const aiRes = await llmDm.generateCustomQuests('Build secure auth service', ctx);
  assert.equal(aiRes.source, 'ai');
  assert.equal(aiRes.value.length, 3);
  for (const q of aiRes.value) {
    assert.ok(q.tags.every((t) => ALL_TAGS.includes(t)), `Unexpected tag in ${q.tags.join(',')}`);
  }

  const offDm = new HybridDungeonMaster(null);
  const offRes = await offDm.generateCustomQuests('Morning gym leg workout', ctx);
  assert.equal(offRes.source, 'offline');
  assert.equal(offRes.value.length, 3);
  for (const q of offRes.value) {
    assert.ok(q.tags.every((t) => ALL_TAGS.includes(t)), `Unexpected offline tag in ${q.tags.join(',')}`);
  }
});

test('resolveBossDamage invokes remote combat engine when configured and falls back on error', async () => {
  const playerStub: any = {
    character: { name: 'Hero', character_class: 'Striker', level: 5 },
    streak: { current_streak: 4 },
    stats: { discipline: 10 },
  };
  const bossStub: any = { name: 'Hydra', current_hp: 500, max_hp: 500, difficulty: 'hard' };
  const questStub: any = { quest_type: 'boss_fight', tags: ['deep_work'] };

  process.env.COMBAT_ENGINE_URL = 'http://combat.internal:8080';
  process.env.COMBAT_ENGINE_TOKEN = 'secret-combat-token';
  let capturedBody: Record<string, unknown> = {};
  let capturedHeader: string | null = null;
  const remote = await resolveBossDamage(playerStub, questStub, bossStub, 100, async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    capturedHeader = (init?.headers as Record<string, string> | undefined)?.['X-Combat-Token'] ?? null;
    return new Response(JSON.stringify({ damageDealt: 185 }), { status: 200 });
  });
  assert.deepEqual(remote, { damage: 185, engine: 'remote' });
  assert.equal(capturedHeader, 'secret-combat-token');
  assert.equal(capturedBody.characterName, 'Hero');
  assert.equal(capturedBody.level, 5);
  assert.ok(Number(capturedBody.baseDamage) >= 1);
  assert.deepEqual(capturedBody.tags, ['deep_work']);
  assert.deepEqual(capturedBody.characterStats, { discipline: 10 });

  const fallback = await resolveBossDamage(playerStub, questStub, bossStub, 100, async () => {
    throw new Error('connection refused');
  });
  assert.equal(fallback.engine, 'local');
  assert.ok(fallback.damage > 0);
});

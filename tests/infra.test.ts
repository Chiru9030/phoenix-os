import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_STATS } from '@/lib/types';
import { ALL_TAGS } from '@/lib/game/rewards';
import { damageForQuest } from '@/lib/game/bosses';
import { computePillars } from '@/lib/game/pillars';
import { MIN_VERIFIED_FOCUS_SEC, isVerifiedFocusSession } from '@/lib/game/focus';
import { VOICE_PRESETS, resolveVoicePreset } from '@/lib/audio/voice-presets';
import { synthesizeVoiceAudio } from '@/lib/ai/tts';
import { getDungeonMaster, HybridDungeonMaster } from '@/lib/ai/hybrid';
import { LlmError, type LlmTransport } from '@/lib/ai/llm';
import { OfflineDungeonMaster } from '@/lib/ai/offline';
import { cronAuthorized } from '@/lib/server/cron';
import { extractBearerToken, shouldEnforceCsrfOrigin } from '@/lib/server/auth-request';
import { formatDayBootstrap } from '@/lib/server/bootstrap';
import { encodeQuestXpSource, parseVerifiedFocusFromXpLogs } from '@/lib/server/quests';
import { logEvent } from '@/lib/server/logger';
import { OnboardSchema, defaultClassForCampaign } from '@/lib/server/player';
import { checkRateLimit, resetMemoryRateLimitStore, resolveRedisConfig } from '@/lib/server/rate-limit';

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

test('damageForQuest computes local boss strike damage cleanly', () => {
  assert.equal(damageForQuest(100, 'side'), 100);
  assert.equal(damageForQuest(100, 'main'), 100);
  assert.equal(damageForQuest(100, 'boss_fight'), 200);
});

test('computePillars rolls up 10 character stats into Build, Mind, Body, and Discipline pillars', () => {
  const { pillars, maxScore } = computePillars({
    coding_skill: 9,
    creativity: 3,
    finance: 6,
    intelligence: 8,
    wisdom: 4,
    strength: 10,
    health: 6,
    discipline: 9,
    communication: 3,
    charisma: 6,
  });
  assert.equal(pillars.length, 4);
  assert.deepEqual(
    pillars.map((p) => [p.label, p.score]),
    [
      ['Build', 6],
      ['Mind', 6],
      ['Body', 8],
      ['Discipline', 6],
    ],
  );
  assert.equal(maxScore, 10);

  // Rounds fractional stat sums cleanly to whole integers
  const rounded = computePillars({
    ...EMPTY_STATS,
    coding_skill: 3,
    intelligence: 3,
    wisdom: 1.26,
  });
  assert.deepEqual(
    rounded.pillars.map((p) => [p.label, p.score]),
    [
      ['Build', 1],
      ['Mind', 2],
      ['Body', 0],
      ['Discipline', 0],
    ],
  );
  for (const p of rounded.pillars) {
    assert.equal(Number.isInteger(p.score), true);
  }
});

test('OfflineDungeonMaster outputs crisp System Tactician copy with zero medieval lore', async () => {
  const dm = new OfflineDungeonMaster();
  const forbidden = /\b(realm|kingdom|chronicler|adventurer|sword|scroll|wraith|hydra|wyrm|dragon|citadel|labyrinth|fortress)\b/i;

  const ctx = {
    characterName: 'Alex',
    level: 4,
    stats: { ...EMPTY_STATS, coding_skill: 12, discipline: 10, strength: 2, health: 2, intelligence: 8, wisdom: 6 },
    campaignSlug: 'placement',
    campaignName: 'Placement Sprint',
    currentStreak: 5,
    isoDate: '2026-12-17',
    dayName: 'Thursday',
    dayOfWeek: 4,
    isWeekend: false,
    difficulty: 'normal' as const,
    focusStats: [],
    recentTitles: [],
    goals: [{ id: 'g1', title: 'Ship Auth Tests', tags: ['coding_practice'], questType: 'main' as const, dueDate: '2026-12-18' }],
    habits: [{ id: 'h1', title: 'Read 20 pages', tags: ['reading'], questType: 'daily_challenge' as const }],
    doubleXpActive: false,
    yesterdayStats: { completed: 3, total: 4 },
  };

  const quests = (await dm.generateDailyQuests(ctx)).value;
  const briefing = (await dm.generateBriefing({ ...ctx, drafts: quests })).value;
  const boss = (await dm.generateBoss({ characterName: 'Alex', level: 4, campaignSlug: 'placement', campaignName: 'Placement Sprint', difficulty: 'normal', seed: 'seed1' })).value;
  const custom = (await dm.generateCustomQuests('Refactor SQL queries', { characterName: 'Alex', level: 4, stats: ctx.stats, difficulty: 'normal', campaignName: 'Placement Sprint' })).value;

  // Briefing: max 2 short sentences, grounded in weakest pillar (Body), yesterday count, and primary target
  const sentenceCount = briefing.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
  assert.ok(sentenceCount <= 2, `Expected max 2 sentences, got ${sentenceCount}: ${briefing}`);
  assert.ok(briefing.includes('3/4 done yesterday'), briefing);
  assert.ok(briefing.includes('Body'), briefing);
  assert.ok(briefing.includes('Ship Auth Tests'), briefing);
  assert.equal(forbidden.test(briefing), false, `Forbidden medieval word in briefing: ${briefing}`);
  assert.equal(forbidden.test(boss.name + ' ' + boss.description), false, `Forbidden word in boss: ${boss.name}`);
  for (const q of [...quests, ...custom]) {
    assert.equal(forbidden.test(q.title + ' ' + q.description), false, `Forbidden word in quest: ${q.title} — ${q.description}`);
  }
});

test('HybridDungeonMaster tracks live / fallback / offline execution telemetry accurately', async () => {
  // 1. Offline mode (no provider)
  const off = new HybridDungeonMaster(null);
  assert.deepEqual(off.telemetry, {
    configuredProvider: 'none',
    activeMode: 'offline',
    lastErrorMessage: null,
    lastCheckedAt: null,
  });

  // 2. Fallback on HTTP error -> captures error + recovers cleanly to live on next success
  let shouldFail = true;
  const flakyTransport: LlmTransport = {
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    json: async () => ({}),
    text: async () => {
      if (shouldFail) throw new LlmError('HTTP 404: model not found sk-secret123', 404);
      return 'Day 3 streak (2/3 done yesterday) — lowest pillar: Mind. Primary target: "Ship API".';
    },
  };

  const dm = new HybridDungeonMaster(flakyTransport, () => {});
  assert.equal(dm.telemetry.configuredProvider, 'gemini:gemini-3.5-flash-lite');
  assert.equal(dm.telemetry.activeMode, 'live');
  assert.equal(dm.telemetry.lastCheckedAt, null);

  const coachCtx = {
    characterName: 'Alex',
    level: 2,
    stats: EMPTY_STATS,
    currentStreak: 3,
    campaignName: 'Placement',
    pendingQuestTitles: ['Ship API'],
    completedToday: 0,
    weakestStat: 'discipline' as const,
  };

  const fbRes = await dm.coach(coachCtx, [], 'Plan my day');
  assert.equal(fbRes.source, 'offline');
  assert.equal(dm.telemetry.activeMode, 'fallback');
  assert.ok(dm.telemetry.lastErrorMessage?.includes('HTTP 404: model not found [REDACTED]'), dm.telemetry.lastErrorMessage ?? '');
  assert.ok(dm.telemetry.lastCheckedAt && Date.parse(dm.telemetry.lastCheckedAt) > 0);

  shouldFail = false;
  const liveRes = await dm.coach(coachCtx, [], 'Plan my day');
  assert.equal(liveRes.source, 'ai');
  assert.equal(dm.telemetry.activeMode, 'live');
  assert.equal(dm.telemetry.lastErrorMessage, null);
});

test('isVerifiedFocusSession enforces 5-minute threshold unless countdown reached zero', () => {
  assert.equal(MIN_VERIFIED_FOCUS_SEC, 300);
  assert.equal(isVerifiedFocusSession(0, false), false);
  assert.equal(isVerifiedFocusSession(299, false), false);
  assert.equal(isVerifiedFocusSession(300, false), true);
  assert.equal(isVerifiedFocusSession(900, false), true);
  assert.equal(isVerifiedFocusSession(0, true), true);
  assert.equal(isVerifiedFocusSession(Number.NaN, false), false);
});

test('HybridDungeonMaster.ping reports live, fallback, and offline diagnostics cleanly', async () => {
  const off = new HybridDungeonMaster(null);
  const offPing = await off.ping();
  assert.equal(offPing.ok, false);
  assert.equal(offPing.activeMode, 'offline');
  assert.equal(offPing.model, null);
  assert.equal(offPing.latencyMs, 0);

  let failPing = true;
  const pingTransport: LlmTransport = {
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    json: async () => ({}),
    text: async () => {
      if (failPing) throw new LlmError('HTTP 401: bad key AIzaSecretToken123', 401);
      return 'System online.';
    },
  };
  const dm = new HybridDungeonMaster(pingTransport, () => {});
  const errPing = await dm.ping();
  assert.equal(errPing.ok, false);
  assert.equal(errPing.activeMode, 'fallback');
  assert.equal(errPing.model, 'gemini-3.5-flash-lite');
  assert.ok(errPing.lastErrorMessage?.includes('[REDACTED]'), errPing.lastErrorMessage ?? '');
  assert.ok(errPing.latencyMs >= 0);

  failPing = false;
  const okPing = await dm.ping();
  assert.equal(okPing.ok, true);
  assert.equal(okPing.activeMode, 'live');
  assert.equal(okPing.lastErrorMessage, null);
  assert.equal(okPing.model, 'gemini-3.5-flash-lite');
});

test('OnboardSchema supports streamlined 2-step payloads while keeping legacy compatibility', () => {
  const parsed = OnboardSchema.parse({
    name: 'Alex',
    campaignSlug: 'placement',
    githubUsername: 'octocat',
    firstGoal: 'Solve 15 DSA problems & ship portfolio update',
    difficulty: 'gentle',
  });
  assert.equal(parsed.characterClass, undefined);
  assert.equal(defaultClassForCampaign('placement'), 'Artificer');
  assert.equal(defaultClassForCampaign('fitness'), 'Warrior');
  assert.equal(defaultClassForCampaign('exam'), 'Scholar');
  assert.equal(defaultClassForCampaign('general'), 'Adventurer');

  const legacy = OnboardSchema.parse({
    name: 'Aria',
    characterClass: 'Artificer',
    campaignSlug: 'placement',
    focusStats: ['coding_skill'],
    difficulty: 'normal',
    timezone: 'Asia/Kolkata',
  });
  assert.equal(legacy.characterClass, 'Artificer');

  assert.throws(() =>
    OnboardSchema.parse({
      name: 'Alex',
      campaignSlug: 'placement',
      githubUsername: 'invalid handle!',
    }),
  );
});

test('synthesizeVoiceAudio resolves curated voice presets and synthesizes or degrades cleanly', async () => {
  assert.equal(VOICE_PRESETS.length, 4);
  assert.equal(resolveVoicePreset('unknown').id, 'christopher');
  assert.equal(resolveVoicePreset('andrew').geminiVoice, 'Orus');

  delete process.env.GEMINI_API_KEY;
  const noKey = await synthesizeVoiceAudio({ text: 'Focus timer started.' });
  assert.equal(noKey.ok, false);
  assert.equal(noKey.source, 'browser');
  assert.equal(noKey.audioBase64, null);

  const okRes = await synthesizeVoiceAudio({
    text: 'Complete your main quest first.',
    voiceId: 'aria',
    apiKey: 'AQ.Ab8DummyTestKey123456',
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      assert.equal(body.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName, 'Kore');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: 'UklGRg==' } }] } }],
        }),
        { status: 200 },
      );
    },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.source, 'gemini-tts');
  assert.equal(okRes.voice, 'aria');
  assert.equal(okRes.mimeType, 'audio/wav');
  assert.equal(okRes.audioBase64, 'UklGRg==');

  const errRes = await synthesizeVoiceAudio({
    text: 'Test secret sanitization',
    apiKey: 'AQ.Ab8DummySecretTokenXYZ',
    fetchImpl: async () => new Response('invalid key AQ.Ab8DummySecretTokenXYZ rejected', { status: 403 }),
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.source, 'browser');
  assert.ok(errRes.error?.includes('[REDACTED]'), errRes.error ?? '');
});

test('resolveRedisConfig & checkRateLimit use KV_REST_API_* fallback when UPSTASH_* are unset', async () => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.KV_REST_API_URL = 'https://kv-redis.example.upstash.io';
  process.env.KV_REST_API_TOKEN = 'kv-token';

  const cfg = resolveRedisConfig(process.env);
  assert.equal(cfg.source, 'vercel_kv');
  assert.equal(cfg.url, 'https://kv-redis.example.upstash.io');

  let calledUrl = '';
  const rl = await checkRateLimit('voice:user-1', {
    limit: 10,
    windowSec: 3600,
    fetchImpl: async (url) => {
      calledUrl = String(url);
      return new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 });
    },
    now: 1_700_000_000_000,
  });
  assert.equal(rl.backend, 'upstash');
  assert.equal(rl.allowed, true);
  assert.equal(rl.remaining, 9);
  assert.equal(calledUrl, 'https://kv-redis.example.upstash.io/pipeline');
});

test('Bearer auth token extraction and CSRF origin rules handle mobile and browser safely', () => {
  assert.equal(extractBearerToken('Bearer eyJ0eXAiOiJKV1QifQ.abc.def'), 'eyJ0eXAiOiJKV1QifQ.abc.def');
  assert.equal(extractBearerToken('bearer   token-123  '), 'token-123');
  assert.equal(extractBearerToken('Basic dXNlcjpwYXNz'), null);
  assert.equal(extractBearerToken('Bearer '), null);
  assert.equal(extractBearerToken(null), null);

  assert.equal(shouldEnforceCsrfOrigin({ method: 'GET', hasValidBearer: false }), false);
  assert.equal(shouldEnforceCsrfOrigin({ method: 'POST', hasValidBearer: true }), false);
  assert.equal(shouldEnforceCsrfOrigin({ method: 'POST', hasValidBearer: false }), true);
});

test('Verified focus ledger encoding enforces >= 5m rule and hydrates cleanly across devices', () => {
  const q1 = '11111111-1111-4111-8111-111111111111';
  const q2 = '22222222-2222-4222-8222-222222222222';
  assert.equal(encodeQuestXpSource('main', q1, null), 'quest:main');
  assert.equal(encodeQuestXpSource('main', q1, 3), 'quest:main');
  assert.equal(encodeQuestXpSource('main', q1, 25), `quest:main:focus:25:${q1}`);

  const map = parseVerifiedFocusFromXpLogs([
    { source: `quest:main:focus:25:${q1}` },
    { source: `quest:side:focus:15:${q2}` },
    { source: 'quest:side' },
    { source: 'boss' },
  ]);
  assert.deepEqual(map, { [q1]: 25, [q2]: 15 });
});

test('formatDayBootstrap returns complete 1-call mobile payload with integer Core Pillars', () => {
  const p = {
    profile: {
      id: 'u1',
      username: 'alex',
      display_name: 'Alex',
      avatar_url: null,
      timezone: 'Asia/Kolkata',
      notification_prefs: { github_username: 'octocat', voice_preset: 'andrew' },
      sound_enabled: false,
    },
    character: {
      id: 'c1',
      user_id: 'u1',
      name: 'Alex',
      character_class: 'Artificer',
      level: 4,
      current_xp: 40,
      lifetime_xp: 380,
      gold: 160,
      avatar_seed: 'seed',
      active_campaign_id: 'camp1',
      focus_stats: ['coding_skill' as const],
      difficulty: 'normal' as const,
      onboarded: true,
      created_at: '2026-12-18T00:00:00Z',
    },
    stats: { ...EMPTY_STATS, coding_skill: 9, intelligence: 5, wisdom: 2 },
    streak: { character_id: 'c1', current_streak: 3, longest_streak: 5, last_active_date: '2026-12-18', freeze_tokens: 1 },
    points: { available: 1, spent: 0 },
    campaign: { id: 'camp1', slug: 'placement', name: 'Placement Campaign', description: null, icon: null, theme_color: null },
  };
  const day = {
    today: '2026-12-18',
    quests: [
      {
        id: 'q1', character_id: 'c1', quest_date: '2026-12-18', quest_type: 'main' as const,
        title: 'Ship API', description: 'Build endpoint', tags: ['coding_practice'],
        xp_reward: 60, gold_reward: 20, stat_rewards: { coding_skill: 2 }, status: 'completed' as const,
        source: 'offline' as const, double_xp: false, goal_id: null, habit_id: null,
        created_at: '2026-12-18T00:00:00Z', completed_at: '2026-12-18T01:00:00Z',
      },
      {
        id: 'q2', character_id: 'c1', quest_date: '2026-12-18', quest_type: 'side' as const,
        title: 'Read docs', description: 'Review notes', tags: ['study'],
        xp_reward: 25, gold_reward: 10, stat_rewards: { intelligence: 1 }, status: 'pending' as const,
        source: 'offline' as const, double_xp: false, goal_id: null, habit_id: null,
        created_at: '2026-12-18T00:00:00Z', completed_at: null,
      },
    ],
    briefing: { id: 'b1', character_id: 'c1', briefing_date: '2026-12-18', narrative: 'Brief.', generated_by: 'offline' },
    event: null,
    boss: null,
    hiddenBoss: null,
    verifiedFocus: { q1: 25 },
  };

  const out = formatDayBootstrap(p, day);
  assert.equal(out.character.level, 4);
  assert.equal(out.character.xp, 40);
  assert.equal(out.character.rank, 1);
  assert.equal(out.pillars.length, 4);
  assert.ok(out.pillars.every((x) => Number.isInteger(x.score)));
  assert.deepEqual(out.todayStats, { completed: 1, total: 2, xpToday: 60 });
  assert.equal(out.githubUsername, 'octocat');
  assert.equal(out.voicePreset, 'andrew');
  assert.deepEqual(out.verifiedFocus, { q1: 25 });
  assert.equal(out.player.level, 4);
});

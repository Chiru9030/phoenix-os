import { z } from 'zod';
import { api, body } from '@/lib/server/api';
import { STAT_NAMES } from '@/lib/types';
import { safeTimezone } from '@/lib/game/dates';
import { cleanText } from '@/lib/ai/sanitize';
import { resolveVoicePreset, VOICE_PRESET_IDS } from '@/lib/audio/voice-presets';
import { HttpError } from '@/lib/server/util';

const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

export const GET = api(async ({ p, dm }) => {
  const rawPrefs = p.profile.notification_prefs ?? {};
  return {
    characterName: p.character.name,
    username: p.profile.username ?? '',
    timezone: p.profile.timezone,
    difficulty: p.character.difficulty,
    focusStats: p.character.focus_stats,
    soundEnabled: Boolean(p.profile.sound_enabled && rawPrefs.sound_opt_in === true),
    hapticsEnabled: Boolean(rawPrefs.haptics_enabled === true),
    voicePreset: resolveVoicePreset(typeof rawPrefs.voice_preset === 'string' ? rawPrefs.voice_preset : undefined).id,
    githubUsername: typeof rawPrefs.github_username === 'string' ? rawPrefs.github_username : '',
    dm: dm.name,
    aiTelemetry: dm.telemetry,
  };
});

const Settings = z.object({
  characterName: z.string().trim().min(2).max(24).optional(),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/, 'Usernames are 3-20 letters, numbers or underscores').optional(),
  timezone: z.string().max(64).optional(),
  soundEnabled: z.boolean().optional(),
  hapticsEnabled: z.boolean().optional(),
  voicePreset: z.enum(VOICE_PRESET_IDS).optional(),
  githubUsername: z.union([z.literal(''), z.string().trim().regex(GITHUB_USERNAME_RE, 'Invalid GitHub username format.')]).optional(),
  difficulty: z.enum(['gentle', 'normal', 'hardcore']).optional(),
  focusStats: z.array(z.enum(STAT_NAMES)).max(3).optional(),
  notificationPrefs: z.object({
    morning_quests: z.boolean(),
    boss_reminders: z.boolean(),
    streak_protection: z.boolean(),
    daily_summary: z.boolean(),
  }).partial().optional(),
});

export const POST = api(async ({ req, db, p }) => {
  const s = await body(req, Settings);
  const profile: Record<string, unknown> = {};
  const character: Record<string, unknown> = {};
  const nextPrefs: Record<string, unknown> = {
    ...p.profile.notification_prefs,
    ...(s.notificationPrefs ?? {}),
  };
  let prefsChanged = !!s.notificationPrefs;

  if (s.username) profile.username = s.username;
  if (s.timezone) profile.timezone = safeTimezone(s.timezone);
  if (s.soundEnabled !== undefined) {
    profile.sound_enabled = s.soundEnabled;
    nextPrefs.sound_opt_in = s.soundEnabled;
    prefsChanged = true;
  }
  if (s.hapticsEnabled !== undefined) {
    nextPrefs.haptics_enabled = s.hapticsEnabled;
    prefsChanged = true;
  }
  if (s.voicePreset !== undefined) {
    nextPrefs.voice_preset = s.voicePreset;
    prefsChanged = true;
  }
  if (s.githubUsername !== undefined) {
    nextPrefs.github_username = s.githubUsername;
    prefsChanged = true;
  }
  if (prefsChanged) profile.notification_prefs = nextPrefs;

  if (s.characterName) character.name = cleanText(s.characterName, 24);
  if (s.difficulty) character.difficulty = s.difficulty;
  if (s.focusStats) character.focus_stats = s.focusStats;

  if (Object.keys(profile).length) {
    const r = await db.from('profiles').update(profile).eq('id', p.profile.id);
    if (r.error) {
      throw new HttpError(
        r.error.code === '23505' ? 409 : 500,
        r.error.code === '23505' ? 'That username is taken.' : r.error.message,
      );
    }
  }
  if (Object.keys(character).length) {
    await db.from('characters').update(character).eq('id', p.character.id);
  }
});

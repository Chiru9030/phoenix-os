import { z } from 'zod';
import { EMPTY_STATS, STAT_NAMES, type CharacterStats } from '@/lib/types';
import { CLASS_NAMES, classStats } from '@/lib/game/classes';
import { safeTimezone } from '@/lib/game/dates';
import { cleanText } from '@/lib/ai/sanitize';
import { HttpError, maybe, must, num, type Db } from './util';
import type { CampaignRow, CharacterRow, ChapterRow, ProfileRow, StoryProgressRow, StreakRow } from './rows';
import { notify } from './notify';

export interface Player {
  profile: ProfileRow; character: CharacterRow; stats: CharacterStats; streak: StreakRow;
  points: { available: number; spent: number }; campaign: CampaignRow | null;
}

export async function ensureProfile(db: Db, user: { id: string; email?: string | null }): Promise<void> {
  const row = await maybe<{ id: string }>(db.from('profiles').select('id').eq('id', user.id).maybeSingle());
  if (row) return;
  const handle = (user.email ?? 'player').split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '') || 'player';
  await db.from('profiles').upsert({ id: user.id, username: `${handle}_${Math.random().toString(36).slice(2, 6)}`, display_name: (user.email ?? 'Adventurer').split('@')[0] }, { onConflict: 'id', ignoreDuplicates: true });
}

export async function loadPlayer(db: Db, userId: string): Promise<Player | null> {
  const [character, profile] = await Promise.all([
    maybe<CharacterRow>(db.from('characters').select('*').eq('user_id', userId).maybeSingle()),
    maybe<ProfileRow>(db.from('profiles').select('*').eq('id', userId).maybeSingle()),
  ]);
  if (!character || !profile) return null;
  const [statsRow, streak, pts, campaign] = await Promise.all([
    must<Record<string, unknown>>(db.from('character_stats').select('*').eq('character_id', character.id).single()),
    must<StreakRow>(db.from('streaks').select('*').eq('character_id', character.id).single()),
    must<{ available_points: number; spent_points: number }>(db.from('character_skill_points').select('*').eq('character_id', character.id).single()),
    character.active_campaign_id ? maybe<CampaignRow>(db.from('campaigns').select('*').eq('id', character.active_campaign_id).maybeSingle()) : Promise.resolve(null),
  ]);
  const stats: CharacterStats = { ...EMPTY_STATS };
  for (const s of STAT_NAMES) stats[s] = num(statsRow[s]);
  return { profile, character: { ...character, gold: num(character.gold), lifetime_xp: num(character.lifetime_xp) }, stats, streak, points: { available: pts.available_points, spent: pts.spent_points }, campaign };
}

export const CAMPAIGN_SLUGS = ['general', 'fitness', 'placement', 'startup', 'upsc', 'exam'] as const;
export const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

const CAMPAIGN_DEFAULT_CLASS: Record<(typeof CAMPAIGN_SLUGS)[number], string> = {
  placement: 'Artificer',
  startup: 'Artificer',
  fitness: 'Warrior',
  exam: 'Scholar',
  upsc: 'Scholar',
  general: 'Adventurer',
};

export function defaultClassForCampaign(slug: (typeof CAMPAIGN_SLUGS)[number]): string {
  return CAMPAIGN_DEFAULT_CLASS[slug] ?? 'Adventurer';
}

export const OnboardSchema = z.object({
  name: z.string().trim().min(2, 'Pick a name with at least 2 characters').max(24),
  characterClass: z.enum(CLASS_NAMES as [string, ...string[]]).optional(),
  campaignSlug: z.enum(CAMPAIGN_SLUGS),
  focusStats: z.array(z.enum(STAT_NAMES)).max(3).default([]),
  difficulty: z.enum(['gentle', 'normal', 'hardcore']).default('normal'),
  timezone: z.string().max(64).optional(),
  githubUsername: z
    .string()
    .trim()
    .refine((v) => v === '' || GITHUB_USERNAME_RE.test(v), 'Invalid GitHub username format')
    .optional(),
  firstGoal: z.string().trim().max(160).optional(),
});
export type OnboardInput = z.infer<typeof OnboardSchema>;

/** Makes sure a character has a progress row for every chapter of a campaign (chapter 1 starts unlocked). */
export async function seedStoryProgress(
  db: Db,
  characterId: string,
  campaignId: string,
  preloadedChapters?: ChapterRow[],
): Promise<void> {
  const [chapters, have] = await Promise.all([
    preloadedChapters
      ? Promise.resolve(preloadedChapters)
      : must<ChapterRow[]>(db.from('story_chapters').select('*').eq('campaign_id', campaignId).order('chapter_number')),
    preloadedChapters
      ? Promise.resolve([] as StoryProgressRow[])
      : must<StoryProgressRow[]>(db.from('character_story_progress').select('chapter_id').eq('character_id', characterId)),
  ]);
  const haveIds = new Set(have.map((r) => r.chapter_id));
  const rows = chapters.filter((c) => !haveIds.has(c.id)).map((c) => ({
    character_id: characterId, chapter_id: c.id, status: c.chapter_number === 1 ? 'unlocked' : 'locked', unlocked_at: c.chapter_number === 1 ? new Date().toISOString() : null,
  }));
  if (rows.length) await must(db.from('character_story_progress').upsert(rows, { onConflict: 'character_id,chapter_id', ignoreDuplicates: true }).select());
}

export async function createCharacter(db: Db, userId: string, input: OnboardInput): Promise<Player> {
  const [existingChar, initialProfile, campaign] = await Promise.all([
    maybe<{ id: string; onboarded: boolean }>(db.from('characters').select('id,onboarded').eq('user_id', userId).maybeSingle()),
    maybe<ProfileRow>(db.from('profiles').select('*').eq('id', userId).maybeSingle()),
    must<CampaignRow>(db.from('campaigns').select('*').eq('slug', input.campaignSlug).single()),
  ]);
  if (existingChar?.onboarded) throw new HttpError(409, 'You already have a character.');

  let profile = initialProfile;
  if (!profile) {
    await ensureProfile(db, { id: userId });
    profile = await must<ProfileRow>(db.from('profiles').select('*').eq('id', userId).single());
  }

  const resolvedClass = input.characterClass ?? defaultClassForCampaign(input.campaignSlug);
  const gh = input.githubUsername?.trim();
  const nextTimezone = input.timezone ? safeTimezone(input.timezone) : undefined;
  const profilePatch: Record<string, unknown> = {};
  if (nextTimezone) {
    profilePatch.timezone = nextTimezone;
    profile = { ...profile, timezone: nextTimezone };
  }
  if (gh) {
    const prefs = { ...(profile.notification_prefs ?? {}), github_username: gh };
    profilePatch.notification_prefs = prefs;
    profile = { ...profile, notification_prefs: prefs };
  }

  const [ch, , chapters] = await Promise.all([
    must<CharacterRow>(db.from('characters').insert({
      user_id: userId, name: cleanText(input.name, 24), character_class: resolvedClass, active_campaign_id: campaign.id,
      focus_stats: input.focusStats, difficulty: input.difficulty, onboarded: true,
    }).select('*').single(), 'create character'),
    Object.keys(profilePatch).length ? db.from('profiles').update(profilePatch).eq('id', userId) : Promise.resolve(null),
    must<ChapterRow[]>(db.from('story_chapters').select('*').eq('campaign_id', campaign.id).order('chapter_number')),
  ]);

  const initialStats = { ...EMPTY_STATS, ...classStats(resolvedClass) };
  await Promise.all([
    must(db.from('character_stats').insert({ character_id: ch.id, ...classStats(resolvedClass) })),
    must(db.from('streaks').insert({ character_id: ch.id })),
    must(db.from('character_skill_points').insert({ character_id: ch.id })),
    seedStoryProgress(db, ch.id, campaign.id, chapters),
    notify(db, userId, { type: 'welcome', title: `System initialized, ${ch.name}`, body: 'Today\'s execution board is live. Complete your first quest to start your streak.' }),
  ]);

  return {
    profile,
    character: { ...ch, gold: num(ch.gold), lifetime_xp: num(ch.lifetime_xp) },
    stats: initialStats,
    streak: {
      character_id: ch.id,
      current_streak: 0,
      longest_streak: 0,
      last_active_date: null,
      freeze_tokens: 1,
    },
    points: { available: 0, spent: 0 },
    campaign,
  };
}

export async function switchCampaign(db: Db, p: Player, slug: string): Promise<CampaignRow> {
  const campaign = await maybe<CampaignRow>(db.from('campaigns').select('*').eq('slug', slug).maybeSingle());
  if (!campaign) throw new HttpError(404, 'Unknown campaign');
  await must(db.from('characters').update({ active_campaign_id: campaign.id }).eq('id', p.character.id));
  await seedStoryProgress(db, p.character.id, campaign.id);
  return campaign;
}

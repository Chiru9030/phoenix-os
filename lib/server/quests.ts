import { ALL_QUESTS_BONUS } from '@/lib/game/xp';
import { finalizeRewards } from '@/lib/game/effects';
import { damageForQuest } from '@/lib/game/bosses';
import { todayInTz } from '@/lib/game/dates';
import { computeBaseRewards, inferTags, normalizeTags } from '@/lib/game/rewards';
import { cleanText } from '@/lib/ai/sanitize';
import type { HybridDungeonMaster } from '@/lib/ai/hybrid';
import type { CharacterStats, QuestType } from '@/lib/types';
import { round2 } from '@/lib/utils';
import { HEAD, HttpError, countOf, maybe, must, type Db } from './util';
import type { BossRow, EventRow, QuestRow } from './rows';
import type { Player } from './player';
import { grantItem, grantProgress, loadEffects, mergeProgress, runAwards, type AwardSummary, type ProgressResult } from './progress';
import { notify } from './notify';

export interface BossHit { id: string; name: string; damage: number; currentHp: number; maxHp: number; defeated: boolean; rewards?: { xp: number; gold: number; itemName?: string } }
export interface CompletionResult {
  quest: { id: string; title: string; type: QuestType };
  xp: number; gold: number; stats: Partial<CharacterStats>; bonuses: string[];
  dayCleared: { xp: number; gold: number } | null;
  progress: ProgressResult; bosses: BossHit[]; awards: AwardSummary;
  guild: { title: string; current: number; target: number; completed: boolean } | null;
  warnings: string[];
}
const emptyAwards = (): AwardSummary => ({ achievements: [], chapters: [], items: [], titles: [], extra: null });

export async function resolveBossDamage(
  p: Player,
  quest: { quest_type: QuestType; tags: string[] },
  boss: BossRow,
  xpEarned: number,
  fetchImpl: typeof fetch = fetch,
): Promise<{ damage: number; engine: 'remote' | 'local' }> {
  const fallbackDamage = damageForQuest(xpEarned, quest.quest_type);
  const combatUrl = process.env.COMBAT_ENGINE_URL?.trim();
  if (!combatUrl) return { damage: fallbackDamage, engine: 'local' };

  try {
    const endpoint = `${combatUrl.replace(/\/+$/, '')}/api/v1/combat/simulate`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = process.env.COMBAT_ENGINE_TOKEN?.trim();
    if (token) headers['X-Combat-Token'] = token;

    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        characterName: p.character.name,
        characterClass: p.character.character_class,
        level: p.character.level,
        currentStreak: p.streak.current_streak,
        questType: quest.quest_type,
        baseDamage: Math.max(1, fallbackDamage),
        tags: quest.tags ?? [],
        characterStats: p.stats,
        bossName: boss.name,
        bossCurrentHp: boss.current_hp,
        bossMaxHp: boss.max_hp,
        bossDifficulty: boss.difficulty,
      }),
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const data = (await res.json()) as { damageDealt?: unknown };
      const dmg = Number(data?.damageDealt);
      if (Number.isFinite(dmg) && dmg >= 1) {
        return { damage: Math.round(dmg), engine: 'remote' };
      }
    } else {
      console.warn(`[combat-engine] remote call returned HTTP ${res.status}, falling back locally`);
    }
  } catch (err) {
    console.warn('[combat-engine] remote call failed, falling back locally:', err instanceof Error ? err.message : String(err));
  }
  return { damage: fallbackDamage, engine: 'local' };
}

async function hitBosses(db: Db, p: Player, quest: QuestRow, xpEarned: number): Promise<{ hits: BossHit[]; extra: ProgressResult | null }> {
  const cid = p.character.id;
  const bosses = await must<BossRow[]>(db.from('boss_battles').select('*').eq('character_id', cid).eq('status', 'active'));
  const hits: BossHit[] = []; let rx = 0, rg = 0;
  for (const b of bosses) {
    const { damage } = await resolveBossDamage(p, quest, b, xpEarned);
    const rows = await must<{ current_hp: number; max_hp: number; defeated_now: boolean }[]>(db.rpc('damage_boss', { p_boss: b.id, p_damage: damage }));
    const r = rows?.[0]; if (!r) continue;
    const hit: BossHit = { id: b.id, name: b.name, damage, currentHp: r.current_hp, maxHp: r.max_hp, defeated: r.defeated_now };
    if (r.defeated_now) {
      rx += b.xp_reward; rg += b.gold_reward;
      const item = b.item_reward_key ? await grantItem(db, cid, b.item_reward_key) : null;
      hit.rewards = { xp: b.xp_reward, gold: b.gold_reward, itemName: item?.name };
      await notify(db, p.profile.id, { type: 'boss', title: `Boss defeated: ${b.name}`, body: `+${b.xp_reward} XP, +${b.gold_reward} Gold` });
    }
    hits.push(hit);
  }
  let extra: ProgressResult | null = null;
  if (rx || rg) {
    extra = await grantProgress(db, cid, { xp: rx, gold: rg });
    await db.from('xp_log').insert({ character_id: cid, source: 'boss', amount: rx });
    await db.from('gold_transactions').insert({ character_id: cid, amount: rg, reason: 'Boss defeated' });
  }
  return { hits, extra };
}

async function contributeToGuild(db: Db, cid: string, xpEarned: number, bonusPct: number) {
  const gm = await maybe<{ guild_id: string }>(db.from('guild_members').select('guild_id').eq('character_id', cid).maybeSingle());
  if (!gm) return null;
  const { ensureGuildQuest } = await import('./social');
  await ensureGuildQuest(db, gm.guild_id);
  const amount = Math.max(1, Math.round(xpEarned * (1 + bonusPct / 100)));
  const rows = await must<{ quest_id: string; title: string; current_value: number; target_value: number; completed_now: boolean }[]>(db.rpc('bump_guild_quest', { p_guild: gm.guild_id, p_amount: amount }));
  const r = rows?.[0];
  return r ? { title: r.title, current: r.current_value, target: r.target_value, completed: r.completed_now } : null;
}

/**
 * Completes a quest and pays everything out. The status flip is the idempotency gate (a quest can only be
 * completed once); the primary reward is one atomic compare-and-set; everything after it is best-effort
 * and reported in `warnings` rather than failing a quest the player has genuinely finished.
 */
export async function completeQuest(db: Db, p: Player, questId: string, now = new Date()): Promise<CompletionResult> {
  const cid = p.character.id, today = todayInTz(p.profile.timezone, now);
  const gate = await db.from('quests').update({ status: 'completed', completed_at: now.toISOString() })
    .eq('id', questId).eq('character_id', cid).eq('status', 'pending').eq('quest_date', today).select('*');
  if (gate.error) throw new Error(gate.error.message);
  if (!gate.data?.length) {
    const q = await maybe<{ status: string }>(db.from('quests').select('status').eq('id', questId).eq('character_id', cid).maybeSingle());
    if (!q) throw new HttpError(404, 'Quest not found');
    throw new HttpError(q.status === 'completed' ? 409 : 410, q.status === 'completed' ? 'You already completed this quest.' : 'This quest has expired.');
  }
  const quest = gate.data[0] as QuestRow;

  let fin: ReturnType<typeof finalizeRewards>, dayCleared: CompletionResult['dayCleared'] = null, progress: ProgressResult, fxBonusGuild = 0, clearedGate = false;
  try {
    const [fx, ev, remaining, total] = await Promise.all([
      loadEffects(db, cid),
      maybe<EventRow>(db.from('random_events').select('*').eq('character_id', cid).eq('event_date', today).maybeSingle()),
      countOf(db.from('quests').select('id', HEAD).eq('character_id', cid).eq('quest_date', today).eq('status', 'pending')),
      countOf(db.from('quests').select('id', HEAD).eq('character_id', cid).eq('quest_date', today)),
    ]);
    fxBonusGuild = fx.guildContributionBonusPct;
    fin = finalizeRewards({ xp: quest.xp_reward, gold: quest.gold_reward, stats: quest.stat_rewards }, { type: quest.quest_type, tags: quest.tags, doubleXp: quest.double_xp }, fx, { festival: ev?.event_type === 'weekend_festival' });
    let xp = fin.xp, gold = fin.gold; const stats: Partial<CharacterStats> = { ...fin.stats };
    if (remaining === 0 && total >= 3) { // all of today's quests are done; the atomic gate guarantees the bonus is paid once, even when the last quests finish simultaneously
      const won = await must<unknown[]>(db.from('daily_briefings').update({ cleared_at: now.toISOString() }).eq('character_id', cid).eq('briefing_date', today).is('cleared_at', null).select('id'));
      if (won.length) {
        clearedGate = true; dayCleared = { xp: ALL_QUESTS_BONUS.xp, gold: ALL_QUESTS_BONUS.gold };
        xp += ALL_QUESTS_BONUS.xp; gold += ALL_QUESTS_BONUS.gold;
        stats.discipline = round2((stats.discipline ?? 0) + ALL_QUESTS_BONUS.discipline);
      }
    }
    progress = await grantProgress(db, cid, { xp, gold, stats, streak: { today, regenMultiplier: fx.freezeRegenMultiplier } });
  } catch (e) {
    await db.from('quests').update({ status: 'pending', completed_at: null }).eq('id', questId); // nothing was paid: let the player retry
    if (clearedGate) await db.from('daily_briefings').update({ cleared_at: null }).eq('character_id', cid).eq('briefing_date', today);
    throw e;
  }

  const warnings: string[] = [];
  const step = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try { return await fn(); } catch (e) { warnings.push(label); console.error(`[completeQuest] ${label}:`, (e as Error).message); return fallback; }
  };
  await step('ledger', async () => {
    const xpRows = [{ character_id: cid, source: `quest:${quest.quest_type}`, amount: fin.xp }];
    const goldRows = [{ character_id: cid, amount: fin.gold, reason: `Quest: ${quest.title}`.slice(0, 120) }];
    if (dayCleared) { xpRows.push({ character_id: cid, source: 'day_cleared', amount: dayCleared.xp }); goldRows.push({ character_id: cid, amount: dayCleared.gold, reason: 'All quests cleared' }); }
    await db.from('xp_log').insert(xpRows); await db.from('gold_transactions').insert(goldRows);
  }, undefined);
  if (quest.goal_id) await step('goal', async () => { await db.from('goals').update({ status: 'done', completed_at: now.toISOString() }).eq('id', quest.goal_id!).eq('character_id', cid); }, undefined);
  const boss = await step('boss', () => hitBosses(db, p, quest, fin.xp), { hits: [] as BossHit[], extra: null as ProgressResult | null });
  progress = mergeProgress(progress, boss.extra);
  const guild = await step('guild', () => contributeToGuild(db, cid, fin.xp, fxBonusGuild), null);
  const awards = await step('awards', () => runAwards(db, { characterId: cid, userId: p.profile.id, campaignId: p.character.active_campaign_id }), emptyAwards());
  progress = mergeProgress(progress, awards.extra);
  if (progress.leveledUp) await step('notify', () => notify(db, p.profile.id, { type: 'level', title: `Level ${progress.levelAfter}!`, body: `You reached level ${progress.levelAfter}.` }), undefined);

  return { quest: { id: quest.id, title: quest.title, type: quest.quest_type }, xp: fin.xp, gold: fin.gold, stats: fin.stats, bonuses: fin.bonuses, dayCleared, progress, bosses: boss.hits, awards, guild, warnings };
}

export async function createQuickQuest(
  db: Db,
  p: Player,
  input: { title: string; type?: QuestType; tags?: string[]; description?: string },
  now = new Date()
): Promise<QuestRow> {
  const today = todayInTz(p.profile.timezone, now);
  const title = cleanText(input.title, 160);
  if (!title) throw new HttpError(400, 'Quest title is required.');
  const tags = input.tags && input.tags.length ? normalizeTags(input.tags) : inferTags(title);
  const type: QuestType = input.type ?? (title.length > 35 ? 'main' : 'side');
  const base = computeBaseRewards({ type, tags, level: p.character.level, difficulty: p.character.difficulty });
  const desc = input.description ? cleanText(input.description, 300) : `Adventurer's task: ${title}. Complete today to earn rewards.`;

  const quest = await must<QuestRow>(
    db.from('quests').insert({
      character_id: p.character.id,
      quest_date: today,
      quest_type: type,
      title,
      description: desc,
      tags,
      xp_reward: base.xp,
      gold_reward: base.gold,
      stat_rewards: base.stats,
      source: 'manual',
      double_xp: false,
    }).select('*').single(),
    'create quest'
  );
  return quest;
}

export async function deletePendingQuest(db: Db, p: Player, questId: string): Promise<void> {
  await must(
    db.from('quests')
      .delete()
      .eq('id', questId)
      .eq('character_id', p.character.id)
      .eq('status', 'pending')
  );
}

export interface AiQuestDraft {
  title: string;
  description: string;
  type: QuestType;
  tags: string[];
}

export async function generateAiQuests(
  db: Db,
  p: Player,
  dm: HybridDungeonMaster,
  prompt: string,
  now = new Date()
): Promise<QuestRow[]> {
  const cleanPrompt = cleanText(prompt, 160);
  if (!cleanPrompt) throw new HttpError(400, 'Please enter a goal or topic for AI quest generation.');
  const today = todayInTz(p.profile.timezone, now);

  const pending = await countOf(
    db.from('quests').select('id', HEAD)
      .eq('character_id', p.character.id)
      .eq('quest_date', today)
      .eq('status', 'pending')
  );
  if (pending >= 12) throw new HttpError(400, 'You already have 12 pending quests today. Complete some before generating more.');

  const dmResult = await dm.generateCustomQuests(cleanPrompt, {
    characterName: p.character.name,
    level: p.character.level,
    stats: p.stats,
    difficulty: p.character.difficulty,
    campaignName: p.campaign?.name ?? 'General',
  });

  const rowsToInsert = dmResult.value.map((d) => {
    const validTags = normalizeTags(d.tags);
    const inferred = validTags.length ? validTags : inferTags(d.title);
    const tags = inferred.length ? inferred : ['deep_work'];
    const base = computeBaseRewards({ type: d.type, tags, level: p.character.level, difficulty: p.character.difficulty });
    return {
      character_id: p.character.id,
      quest_date: today,
      quest_type: d.type,
      title: cleanText(d.title, 160),
      description: cleanText(d.description, 400),
      tags,
      xp_reward: base.xp,
      gold_reward: base.gold,
      stat_rewards: base.stats,
      source: dmResult.source,
      double_xp: false,
    };
  });

  const quests = await must<QuestRow[]>(
    db.from('quests').insert(rowsToInsert).select('*'),
    'insert ai quests'
  );

  return quests;
}

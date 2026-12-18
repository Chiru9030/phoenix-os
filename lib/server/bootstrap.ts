import { computePillars } from '@/lib/game/pillars';
import { crestTier } from '@/lib/game/xp';
import { resolveVoicePreset } from '@/lib/audio/voice-presets';
import type { Player } from './player';
import type { DayState } from './daily';
import { playerView } from './view';

/**
 * Formats a complete single-request Today bootstrap payload used by both
 * web callers (`GET /api/day`) and native mobile clients (`GET /api/mobile/bootstrap`).
 */
export function formatDayBootstrap(p: Player, day: DayState) {
  const player = playerView(p, day.today);
  const { pillars } = computePillars(p.stats);
  const completedQuests = day.quests.filter((q) => q.status === 'completed');
  const xpToday = completedQuests.reduce((sum, q) => sum + q.xp_reward * (q.double_xp ? 2 : 1), 0);
  const prefs = p.profile.notification_prefs ?? {};

  return {
    player,
    ...day,
    character: {
      id: p.character.id,
      name: p.character.name,
      characterClass: p.character.character_class,
      level: p.character.level,
      xp: p.character.current_xp,
      xpToNext: player.xpToNext,
      lifetimeXp: p.character.lifetime_xp,
      gold: p.character.gold,
      rank: crestTier(p.character.level),
      campaign: player.campaign,
    },
    streak: player.streak,
    pillars,
    rawStats: p.stats,
    todayStats: {
      completed: completedQuests.length,
      total: day.quests.length,
      xpToday,
    },
    githubUsername: typeof prefs.github_username === 'string' ? prefs.github_username.trim() : '',
    voicePreset: resolveVoicePreset(typeof prefs.voice_preset === 'string' ? prefs.voice_preset : undefined).id,
  };
}

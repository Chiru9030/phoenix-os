import { getGameState } from '@/lib/server/session';
import { dungeonMaster } from '@/lib/server/dm';
import { PageHeader } from '@/components/ui/primitives';
import { SettingsClient } from '@/components/game/SettingsClient';
import { resolveVoicePreset } from '@/lib/audio/voice-presets';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { p } = await getGameState();
  const dm = dungeonMaster();
  const rawPrefs = p.profile.notification_prefs ?? {};
  const prefs = {
    morning_quests: rawPrefs.morning_quests !== false,
    boss_reminders: rawPrefs.boss_reminders !== false,
    streak_protection: rawPrefs.streak_protection !== false,
    daily_summary: rawPrefs.daily_summary !== false,
  };
  const soundEnabled = Boolean(p.profile.sound_enabled && rawPrefs.sound_opt_in === true);
  const hapticsEnabled = Boolean(rawPrefs.haptics_enabled === true);
  const voicePreset = resolveVoicePreset(typeof rawPrefs.voice_preset === 'string' ? rawPrefs.voice_preset : undefined).id;
  const githubUsername = typeof rawPrefs.github_username === 'string' ? rawPrefs.github_username : '';

  return (
    <>
      <PageHeader title="Settings" subtitle="Profile, AI status, GitHub verification, and sensory preferences." />
      <SettingsClient
        initial={{
          characterName: p.character.name,
          username: p.profile.username ?? '',
          timezone: p.profile.timezone,
          difficulty: p.character.difficulty,
          focusStats: p.character.focus_stats,
          soundEnabled,
          hapticsEnabled,
          voicePreset,
          githubUsername,
          prefs,
          dm: dm.name,
          aiTelemetry: dm.telemetry,
        }}
      />
    </>
  );
}

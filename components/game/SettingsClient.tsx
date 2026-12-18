'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Bot, CheckCircle2, GitBranch, LogOut, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, Input, Label, Select } from '@/components/ui/primitives';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/client/api';
import { playBriefingVoice, stopSpeaking } from '@/lib/audio/voice';
import { VOICE_PRESETS, type VoicePresetId } from '@/lib/audio/voice-presets';
import { STAT_LABELS, STAT_NAMES, type Difficulty, type StatName } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { AiPingResult, AiTelemetry } from '@/lib/ai/hybrid';
import { useGame } from './GameProvider';

export interface SettingsData {
  characterName: string;
  username: string;
  timezone: string;
  difficulty: Difficulty;
  focusStats: StatName[];
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  voicePreset: VoicePresetId;
  githubUsername: string;
  prefs: {
    morning_quests: boolean;
    boss_reminders: boolean;
    streak_protection: boolean;
    daily_summary: boolean;
  };
  dm: string;
  aiTelemetry: AiTelemetry;
}

const PREF_LABELS = {
  morning_quests: 'Morning board ready',
  boss_reminders: 'Weekly target deadline warning',
  streak_protection: 'Evening streak reminder',
  daily_summary: 'Daily summary',
} as const;

export function SettingsClient({ initial }: { initial: SettingsData }) {
  const router = useRouter();
  const game = useGame();
  const [s, setS] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [ghBusy, setGhBusy] = React.useState(false);
  const [ghStatus, setGhStatus] = React.useState<string | null>(null);
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiPing, setAiPing] = React.useState<AiPingResult | null>(null);
  const [voicePlaying, setVoicePlaying] = React.useState(false);
  const [zones, setZones] = React.useState<string[]>([initial.timezone]);

  React.useEffect(() => {
    const z = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
    if (z?.length) setZones(z.includes(initial.timezone) ? z : [initial.timezone, ...z]);
  }, [initial.timezone]);

  React.useEffect(() => () => stopSpeaking(), []);

  const toggleFocus = (st: StatName) =>
    setS((x) => ({
      ...x,
      focusStats: x.focusStats.includes(st)
        ? x.focusStats.filter((y) => y !== st)
        : x.focusStats.length < 3
        ? [...x.focusStats, st]
        : x.focusStats,
    }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/api/settings', {
        body: {
          characterName: s.characterName,
          username: s.username,
          timezone: s.timezone,
          soundEnabled: s.soundEnabled,
          hapticsEnabled: s.hapticsEnabled,
          voicePreset: s.voicePreset,
          githubUsername: s.githubUsername.trim(),
          difficulty: s.difficulty,
          focusStats: s.focusStats,
          notificationPrefs: s.prefs,
        },
      });
      game.toast({ tone: 'sage', title: 'Settings saved' });
      router.refresh();
    } catch (err) {
      game.play('error');
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function verifyGithub() {
    const handle = s.githubUsername.trim();
    if (!handle || ghBusy) return;
    setGhBusy(true);
    setGhStatus(null);
    try {
      const res = await api<{ verified: boolean; message: string }>('/api/verify/github', {
        body: { username: handle },
      });
      setGhStatus(res.message);
      game.toast({ tone: res.verified ? 'sage' : 'arcane', title: res.verified ? 'GitHub Verified' : 'No Commits Found', body: res.message });
    } catch (err) {
      setGhStatus((err as Error).message);
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setGhBusy(false);
    }
  }

  async function testAi() {
    if (aiBusy) return;
    setAiBusy(true);
    try {
      const res = await api<AiPingResult>('/api/settings/test-ai', { method: 'POST', body: {} });
      setAiPing(res);
      setS((x) => ({ ...x, aiTelemetry: res.telemetry }));
      game.toast({
        tone: res.ok ? 'sage' : res.activeMode === 'offline' ? 'arcane' : 'ember',
        title: res.ok ? `AI Live (${res.latencyMs}ms)` : res.activeMode === 'offline' ? 'Offline Engine Active' : 'AI Connection Failed',
        body: res.lastErrorMessage ?? (res.model ? `Verified ${res.model}` : 'No external API key set.'),
      });
    } catch (err) {
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setAiBusy(false);
    }
  }

  const ai = s.aiTelemetry;
  const modeTone = ai.activeMode === 'live' ? 'sage' : ai.activeMode === 'fallback' ? 'ember' : 'muted';
  const modeLabel = ai.activeMode === 'live' ? 'Live LLM' : ai.activeMode === 'fallback' ? 'Fallback (Degraded)' : 'Offline Tactician';

  return (
    <form onSubmit={save} className="space-y-5">
      {/* ── Profile ──────────────────────────────────────────────── */}
      <section className="card space-y-4 p-5">
        <h2 className="text-sm font-semibold text-[#FAFAFA]">Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cn">Display name</Label>
            <Input
              id="cn"
              value={s.characterName}
              minLength={2}
              maxLength={24}
              onChange={(e) => setS({ ...s, characterName: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="un">Handle</Label>
            <Input
              id="un"
              value={s.username}
              pattern="[a-z0-9_]{3,20}"
              title="3-20 lowercase letters, numbers or underscores"
              onChange={(e) => setS({ ...s, username: e.target.value.toLowerCase() })}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="tz">Timezone</Label>
            <Select id="tz" value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-[#71717A]">Daily quest boards and streaks roll over at midnight in this timezone.</p>
          </div>
        </div>
      </section>

      {/* ── AI Status ────────────────────────────────────────────── */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[#F97316]" aria-hidden />
            <h2 className="text-sm font-semibold text-[#FAFAFA]">System Tactician AI</h2>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={modeTone} className="num">
              {modeLabel}
            </Badge>
            <Button type="button" variant="outline" size="sm" onClick={testAi} disabled={aiBusy}>
              {aiBusy ? 'Testing...' : 'Test AI Connection'}
            </Button>
          </div>
        </div>
        <div className="grid gap-1.5 text-xs text-[#A1A1AA] sm:grid-cols-2">
          <p>
            Configured provider: <span className="num font-medium text-[#FAFAFA]">{ai.configuredProvider}</span>
          </p>
          <p>
            Last checked:{' '}
            <span className="num text-[#FAFAFA]">
              {ai.lastCheckedAt ? new Date(ai.lastCheckedAt).toLocaleTimeString() : 'No calls yet'}
            </span>
          </p>
          {aiPing && (
            <>
              <p>
                Model: <span className="num font-medium text-[#FAFAFA]">{aiPing.model ?? 'offline'}</span>
              </p>
              <p>
                Latency: <span className="num font-medium text-[#FAFAFA]">{aiPing.latencyMs}ms</span>
              </p>
            </>
          )}
        </div>
        {ai.activeMode === 'fallback' && ai.lastErrorMessage ? (
          <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#F87171]">
            <strong>Fallback triggered:</strong> {ai.lastErrorMessage}
          </div>
        ) : (
          <p className="text-xs text-[#71717A]">
            {ai.activeMode === 'live'
              ? 'Live provider is configured and operating normally with deterministic safety fallback.'
              : 'Running the deterministic System Tactician engine. Set GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY to enable live model calls.'}
          </p>
        )}
      </section>

      {/* ── GitHub Username & Verification ──────────────────────── */}
      <section className="card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#FAFAFA]" aria-hidden />
          <h2 className="text-sm font-semibold text-[#FAFAFA]">GitHub Username</h2>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            id="gh"
            aria-label="GitHub username"
            value={s.githubUsername}
            onChange={(e) => setS({ ...s, githubUsername: e.target.value })}
            placeholder="e.g. Chiru9030"
            maxLength={39}
            className="sm:max-w-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="md"
            loading={ghBusy}
            disabled={!s.githubUsername.trim()}
            onClick={verifyGithub}
          >
            <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
            Verify Today&apos;s Commits
          </Button>
        </div>
        {ghStatus && <p className="text-xs text-[#A1A1AA]">{ghStatus}</p>}
      </section>

      {/* ── Sensory & Gameplay ──────────────────────────────────── */}
      <section className="card space-y-4 p-5">
        <h2 className="text-sm font-semibold text-[#FAFAFA]">Preferences &amp; Sensory Controls</h2>

        <div>
          <Label htmlFor="df">Daily Quest Load</Label>
          <Select id="df" value={s.difficulty} onChange={(e) => setS({ ...s, difficulty: e.target.value as Difficulty })}>
            <option value="gentle">Gentle (~4 quests / day)</option>
            <option value="normal">Standard (~5-6 quests / day)</option>
            <option value="hardcore">Hardcore (up to 8 quests / day, +15% XP)</option>
          </Select>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-[#A1A1AA]">Focus Stats (up to 3)</legend>
          <div className="flex flex-wrap gap-1.5">
            {STAT_NAMES.map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={s.focusStats.includes(st)}
                onClick={() => toggleFocus(st)}
                className={cn(
                  'rounded-md border px-3 py-1 text-xs font-medium transition-colors',
                  s.focusStats.includes(st)
                    ? 'border-[#F97316] bg-[#F97316]/15 text-[#F97316]'
                    : 'border-[#222228] bg-[#18181C] text-[#A1A1AA] hover:border-[#2E2E36]',
                )}
              >
                {STAT_LABELS[st]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex items-center justify-between border-t border-[#222228] pt-3">
          <div>
            <Label htmlFor="snd" className="mb-0 text-sm text-[#FAFAFA]">
              Sound effects
            </Label>
            <p className="text-xs text-[#71717A]">Subtle Web Audio feedback on actions (muted by default)</p>
          </div>
          <Switch id="snd" checked={s.soundEnabled} onCheckedChange={(v) => setS({ ...s, soundEnabled: v })} />
        </div>

        <div className="flex items-center justify-between border-t border-[#222228] pt-3">
          <div>
            <Label htmlFor="hap" className="mb-0 text-sm text-[#FAFAFA]">
              Mobile haptics
            </Label>
            <p className="text-xs text-[#71717A]">Vibration feedback on quest completion (off by default)</p>
          </div>
          <Switch id="hap" checked={s.hapticsEnabled} onCheckedChange={(v) => setS({ ...s, hapticsEnabled: v })} />
        </div>

        <div className="space-y-2 border-t border-[#222228] pt-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label htmlFor="voice-preset" className="mb-0 text-sm text-[#FAFAFA]">
                Narrator voice
              </Label>
              <p className="text-xs text-[#71717A]">On-demand neural briefing voice (click Listen on Today; never auto-plays)</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select
              id="voice-preset"
              value={s.voicePreset}
              onChange={(e) => setS({ ...s, voicePreset: e.target.value as VoicePresetId })}
              className="sm:max-w-xs"
            >
              {VOICE_PRESETS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={async () => {
                if (voicePlaying) {
                  stopSpeaking();
                  setVoicePlaying(false);
                  return;
                }
                setVoicePlaying(true);
                await playBriefingVoice(
                  'System Tactician online. Main quest queued—start a 25-minute focus session.',
                  {
                    voiceId: s.voicePreset,
                    onEnd: () => setVoicePlaying(false),
                    onError: () => setVoicePlaying(false),
                  },
                );
              }}
            >
              <Volume2 className="h-4 w-4 text-[#F97316]" aria-hidden />
              <span>{voicePlaying ? 'Stop Preview' : 'Preview Voice'}</span>
            </Button>
          </div>
        </div>
      </section>

      {/* ── Notifications ───────────────────────────────────────── */}
      <section className="card space-y-3 p-5">
        <h2 className="text-sm font-semibold text-[#FAFAFA]">Notifications</h2>
        {(Object.keys(PREF_LABELS) as (keyof typeof PREF_LABELS)[]).map((k) => (
          <div key={k} className="flex items-center justify-between py-0.5">
            <Label htmlFor={k} className="mb-0 text-xs text-[#A1A1AA]">
              {PREF_LABELS[k]}
            </Label>
            <Switch
              id={k}
              checked={s.prefs[k]}
              onCheckedChange={(v) => setS({ ...s, prefs: { ...s.prefs, [k]: v } })}
            />
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          Save changes
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => {
            const f = document.createElement('form');
            f.method = 'post';
            f.action = '/auth/signout';
            document.body.appendChild(f);
            f.submit();
          }}
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>
    </form>
  );
}

import { admin } from '@/lib/supabase/admin';
import { getGameState } from '@/lib/server/session';
import { loadWeekXp } from '@/lib/server/loaders';
import { HEAD, countOf } from '@/lib/server/util';
import { dayName, dayOfWeekFor } from '@/lib/game/dates';
import { computePillars } from '@/lib/game/pillars';
import { inferTags } from '@/lib/game/rewards';
import { Bar, Card, CardBody, CardHeader, CardTitle } from '@/components/ui/primitives';
import { QuestBoard } from '@/components/game/QuestBoard';
import { BossCard } from '@/components/game/BossCard';
import { EventBanner } from '@/components/game/EventBanner';
import { GithubSyncButton } from '@/components/game/GithubSyncButton';
import { BriefingVoiceButton } from '@/components/game/BriefingVoiceButton';
import { resolveVoicePreset } from '@/lib/audio/voice-presets';

export const metadata = { title: 'Today' };

/** Condenses tactical briefings to at most 2 concise sentences. */
function conciseBriefing(text: string | null | undefined): string {
  if (!text) return 'Prioritize your Main Quest first, then clear remaining habits.';
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  return sentences.slice(0, 2).join(' ');
}

export default async function Dashboard() {
  const { p, day, view } = await getGameState();
  const db = admin();
  const [week, completedEver] = await Promise.all([
    loadWeekXp(db, p, day.today),
    countOf(db.from('quests').select('id', HEAD).eq('character_id', p.character.id).eq('status', 'completed')),
  ]);

  const todayIndex = (dayOfWeekFor(day.today) + 6) % 7;
  const todayXp = week.xpByDay[todayIndex] ?? 0;
  const completedCount = day.quests.filter((q) => q.status === 'completed').length;
  const totalCount = day.quests.length;

  const { pillars, maxScore } = computePillars(p.stats);

  const githubUsername = typeof p.profile.notification_prefs?.github_username === 'string'
    ? p.profile.notification_prefs.github_username.trim()
    : '';
  const voicePreset = resolveVoicePreset(
    typeof p.profile.notification_prefs?.voice_preset === 'string'
      ? p.profile.notification_prefs.voice_preset
      : undefined,
  ).id;
  const briefingText = conciseBriefing(day.briefing?.narrative);
  const hasCodeOrBuildQuest = day.quests.some((q) => {
    const tags = q.tags.length ? q.tags : inferTags(q.title);
    return tags.some((t) => t === 'coding_practice' || t === 'internship' || t === 'creative' || t === 'finance');
  });

  // Zero-punishment comeback banner if current streak is 0 after prior activity
  const showMomentumReset = view.streak.current === 0 && (
    completedEver > 0 || p.streak.longest_streak > 0 || (p.streak.last_active_date !== null && p.streak.freeze_tokens === 0)
  );

  return (
    <div className="space-y-5">
      {/* ── Top Strip (Compact, < 80px) ───────────────────────────── */}
      <section
        aria-label="Daily overview"
        className="flex flex-col justify-between gap-3 border-b border-[#222228] pb-4 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A]">
            <span className="font-semibold text-[#FAFAFA]">{dayName(day.today)}</span>
            <span className="num">{day.today}</span>
            <span>·</span>
            <span className="text-[#F97316]">{p.campaign?.name ?? 'General Track'}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <p className="line-clamp-1 text-xs text-[#A1A1AA]">
              {briefingText}
            </p>
            <BriefingVoiceButton text={briefingText} voiceId={voicePreset} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          <GithubSyncButton
            githubUsername={githubUsername}
            hasCodeOrBuildQuest={hasCodeOrBuildQuest}
            today={day.today}
          />
          <div className="num flex shrink-0 items-center gap-2 rounded-lg border border-[#222228] bg-[#111114] px-3 py-1.5 text-xs font-medium text-[#FAFAFA]">
            <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden />
            <span>
              {completedCount} / {totalCount} Quests Done ·{' '}
              <span className="text-[#F97316]">+{todayXp} XP today</span>
            </span>
          </div>
        </div>
      </section>

      {day.event && <EventBanner event={day.event} />}

      {/* ── Primary 70% Quest List / Secondary 30% Context ──────────── */}
      <div className="grid gap-6 lg:grid-cols-[7fr_3fr]">
        <section aria-label="Today's quests" className="min-w-0">
          <QuestBoard
            quests={day.quests}
            today={day.today}
            campaignName={p.campaign?.name ?? 'Focused Productivity'}
            showInlineAdd
            showMomentumReset={showMomentumReset}
          />
        </section>

        <aside className="space-y-4">
          {day.hiddenBoss && <BossCard boss={day.hiddenBoss} compact />}
          {day.boss && <BossCard boss={day.boss} compact />}

          <Card>
            <CardHeader>
              <CardTitle>4 Core Pillars</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              {pillars.map((pillar) => (
                <div key={pillar.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#FAFAFA]">{pillar.label}</span>
                    <span className="num text-[#A1A1AA]">{pillar.score}</span>
                  </div>
                  <Bar value={pillar.score} max={maxScore} tone="accent" label={pillar.label} className="h-1.5" />
                </div>
              ))}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}

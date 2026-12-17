import Link from 'next/link';
import { ChevronRight, Flame, ShieldCheck, Snowflake, TrendingUp } from 'lucide-react';
import { admin } from '@/lib/supabase/admin';
import { getGameState } from '@/lib/server/session';
import { loadWeekXp } from '@/lib/server/loaders';
import { dayOfWeekFor } from '@/lib/game/dates';
import { computePillars } from '@/lib/game/pillars';
import { crestTier } from '@/lib/game/xp';
import { Badge, Bar, Card, CardBody, CardHeader, CardTitle, PageHeader } from '@/components/ui/primitives';
import { WeekXpChart } from '@/components/game/WeekXpChart';
import { STAT_LABELS, STAT_NAMES } from '@/lib/types';

export const metadata = { title: 'Stats' };

export default async function CharacterPage() {
  const { p, day, view } = await getGameState();
  const week = await loadWeekXp(admin(), p, day.today);
  const { pillars, maxScore } = computePillars(p.stats);
  const maxRaw = Math.max(10, ...STAT_NAMES.map((s) => p.stats[s]));
  const sortedRaw = [...STAT_NAMES].sort((a, b) => p.stats[b] - p.stats[a]);
  const xpPct = Math.round((view.currentXp / Math.max(1, view.xpToNext)) * 100);
  const weeklyXp = week.xpByDay.reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stats"
        subtitle="Core execution pillars, weekly XP momentum, and streak history."
      />

      {/* Primary Visual Focus: 4 Core Pillars & Weekly XP Output */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>4 Core Pillars</CardTitle>
            <span className="text-[11px] text-[#71717A]">Rolled up from 10 attributes</span>
          </CardHeader>
          <CardBody className="space-y-4">
            {pillars.map((pillar) => (
              <div key={pillar.key}>
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold text-[#FAFAFA]">{pillar.label}</span>
                    <span className="ml-2 text-[11px] text-[#71717A]">{pillar.subtitle}</span>
                  </div>
                  <span className="num text-xs font-semibold text-[#F97316]">{pillar.score}</span>
                </div>
                <Bar value={pillar.score} max={maxScore} tone="accent" label={pillar.label} className="h-2" />
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Weekly XP Output</CardTitle>
            <span className="num text-xs font-semibold text-[#F97316]">{weeklyXp} XP</span>
          </CardHeader>
          <CardBody>
            <WeekXpChart xpByDay={week.xpByDay} todayIndex={(dayOfWeekFor(day.today) + 6) % 7} height={220} />
          </CardBody>
        </Card>
      </div>

      {/* Progression & Streak Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="label-caps">Level</span>
            <TrendingUp className="h-4 w-4 text-[#F97316]" aria-hidden />
          </div>
          <p className="num mt-2 text-2xl font-bold text-[#FAFAFA]">LVL {view.level}</p>
          <div className="mt-2">
            <Bar value={view.currentXp} max={view.xpToNext} tone="accent" label="XP to next level" />
            <p className="num mt-1 text-[11px] text-[#71717A]">
              {view.currentXp} / {view.xpToNext} XP ({xpPct}%)
            </p>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="label-caps">Streak</span>
            <Flame className="h-4 w-4 text-[#F97316]" aria-hidden />
          </div>
          <p className="num mt-2 text-2xl font-bold text-[#FAFAFA]">{view.streak.current}d</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="muted" className="num text-[10px]">
              <ShieldCheck className="h-3 w-3" aria-hidden />
              Best {view.streak.longest}d
            </Badge>
            <Badge tone="muted" className="num text-[10px]">
              <Snowflake className="h-3 w-3" aria-hidden />
              {view.streak.freezeTokens} freeze
            </Badge>
          </div>
        </Card>

        <Card className="p-4">
          <span className="label-caps">Lifetime XP</span>
          <p className="num mt-2 text-2xl font-bold text-[#F97316]">{view.lifetimeXp.toLocaleString()}</p>
          <p className="num mt-2 text-xs text-[#71717A]">+{weeklyXp.toLocaleString()} XP this week</p>
        </Card>

        <Card className="p-4">
          <span className="label-caps">Rank &amp; Track</span>
          <p className="mt-2 text-lg font-semibold text-[#FAFAFA]">
            Rank {crestTier(view.level)} · {view.characterClass}
          </p>
          <p className="mt-1 truncate text-xs text-[#A1A1AA]">{view.campaign?.name ?? 'General Track'}</p>
        </Card>
      </div>

      {/* Collapsed-by-default Disclosure for Raw 10 Underlying Attributes */}
      <details className="group rounded-xl border border-[#222228] bg-[#111114]">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]">
          <span className="flex items-center gap-2">
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" aria-hidden />
            <span>View all 10 underlying attributes</span>
          </span>
          <Link href="/settings" className="text-[11px] font-medium text-[#F97316] hover:text-[#FB923C]">
            Edit focus stats →
          </Link>
        </summary>
        <div className="border-t border-[#222228] px-4 py-4">
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {sortedRaw.map((s) => {
              const isFocus = p.character.focus_stats.includes(s);
              return (
                <li key={s}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-[#A1A1AA]">
                      {STAT_LABELS[s]}
                      {isFocus && <span className="ml-1.5 text-[10px] font-semibold text-[#F97316]">FOCUS</span>}
                    </span>
                    <span className="num font-semibold text-[#FAFAFA]">{Math.floor(p.stats[s])}</span>
                  </div>
                  <Bar
                    value={p.stats[s]}
                    max={maxRaw}
                    tone={isFocus ? 'accent' : 'arcane'}
                    label={STAT_LABELS[s]}
                    className="h-1.5"
                  />
                </li>
              );
            })}
          </ul>
        </div>
      </details>
    </div>
  );
}

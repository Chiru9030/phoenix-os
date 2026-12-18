'use client';
import { Check, Loader2, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { QuestType } from '@/lib/types';

export interface QuestLite {
  id: string;
  quest_type: QuestType;
  title: string;
  description: string;
  tags: string[];
  xp_reward: number;
  gold_reward: number;
  status: 'pending' | 'completed' | 'expired';
  source: string;
  double_xp: boolean;
  habit_id?: string | null;
}

const TAG_PILL: Record<string, string> = {
  coding_practice: 'CODE',
  internship: 'CODE',
  gym: 'BODY',
  cardio: 'BODY',
  health: 'BODY',
  sleep: 'BODY',
  hydration: 'BODY',
  study: 'MIND',
  reading: 'MIND',
  meditation: 'MIND',
  deep_work: 'MIND',
  writing: 'MIND',
  finance: 'FIN',
  creative: 'BUILD',
  networking: 'COMMS',
  speaking: 'COMMS',
  admin: 'OPS',
  wake_up_early: 'OPS',
};

const TYPE_FALLBACK_PILL: Record<QuestType, string> = {
  boss_fight: 'BOSS',
  main: 'CORE',
  side: 'TASK',
  daily_challenge: 'HABIT',
};

function resolveTagPill(tags: string[], type: QuestType): string {
  for (const t of tags) {
    if (TAG_PILL[t]) return TAG_PILL[t];
  }
  return TYPE_FALLBACK_PILL[type];
}

export function QuestCard({
  quest,
  done,
  busy,
  isFocused = false,
  verifiedMinutes = null,
  onComplete,
  onFocus,
}: {
  quest: QuestLite;
  done: boolean;
  busy: boolean;
  isFocused?: boolean;
  verifiedMinutes?: number | null;
  onComplete: () => void;
  onFocus?: () => void;
}) {
  const isMain = quest.quest_type === 'main' || quest.quest_type === 'boss_fight';
  const isBoss = quest.quest_type === 'boss_fight';
  const isDailyHabit = quest.quest_type === 'daily_challenge' || !!quest.habit_id;
  const supportsFocus = !done && !isDailyHabit && !!onFocus;
  const xp = quest.xp_reward * (quest.double_xp ? 2 : 1);
  const pill = resolveTagPill(quest.tags, quest.quest_type);

  return (
    <article
      className={cn(
        'group flex flex-col gap-2 rounded-lg border border-[#222228] bg-[#111114] px-3.5 py-2.5 transition-colors sm:flex-row sm:items-center sm:gap-3',
        !done && 'hover:border-[#2E2E36]',
        !done && isMain && 'border-l-2 border-l-[#F97316]',
        !done && isBoss && 'border-l-2 border-l-[#EF4444]',
        isFocused && !done && 'border-[#F97316]/60 bg-[#18181C]',
        done && 'opacity-60',
      )}
      aria-label={`${pill}: ${quest.title}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        <button
          type="button"
          onClick={onComplete}
          disabled={done || busy}
          aria-label={done ? `Completed: ${quest.title}` : `Complete quest: ${quest.title}`}
          className={cn(
            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors sm:mt-0',
            done
              ? 'border-[#22C55E]/60 bg-[#22C55E]/15 text-[#22C55E]'
              : 'border-[#2E2E36] bg-[#18181C] text-transparent hover:border-[#F97316]',
          )}
        >
          {busy ? (
            <Loader2 className="h-3 w-3 animate-spin text-[#F97316]" aria-hidden />
          ) : (
            <Check
              className={cn('h-3.5 w-3.5', done ? 'opacity-100' : 'opacity-0 group-hover:opacity-30 group-hover:text-[#F97316]')}
              aria-hidden
            />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p className={cn('text-sm font-medium leading-snug text-[#FAFAFA] sm:truncate', done && 'line-through text-[#71717A]')}>
            {quest.title}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pl-8 sm:justify-start sm:pl-0">
        {done && verifiedMinutes ? (
          <span className="num rounded border border-[#22C55E]/40 bg-[#22C55E]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#22C55E]">
            Verified Focus · {verifiedMinutes}m
          </span>
        ) : null}

        {supportsFocus && (
          <button
            type="button"
            onClick={onFocus}
            disabled={busy}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors',
              isFocused
                ? 'border-[#F97316] bg-[#F97316]/20 text-[#F97316]'
                : isMain
                ? 'border-[#F97316]/40 bg-[#F97316]/10 text-[#FB923C] hover:bg-[#F97316]/20'
                : 'border-[#222228] bg-[#18181C] text-[#A1A1AA] hover:border-[#2E2E36] hover:text-[#FAFAFA]',
            )}
          >
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden />
            <span>{isFocused ? 'Active' : 'Focus'}</span>
          </button>
        )}

        <span className="rounded border border-[#222228] bg-[#18181C] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#A1A1AA]">
          {pill}
        </span>
        <span className={cn('num text-xs font-medium', done ? 'text-[#71717A]' : 'text-[#F97316]')}>
          +{xp} XP
        </span>
      </div>
    </article>
  );
}

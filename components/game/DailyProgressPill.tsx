'use client';

import * as React from 'react';

interface OptimisticEventDetail {
  questId: string;
  state: 'pending_complete' | 'rollback';
  xp?: number;
}

export function dispatchOptimisticQuest(detail: OptimisticEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OptimisticEventDetail>('phoenix:quest-optimistic', { detail }));
}

export function DailyProgressPill({
  initialDone,
  total,
  initialXp,
  completedIds,
}: {
  initialDone: number;
  total: number;
  initialXp: number;
  completedIds: string[];
}) {
  const [optimistic, setOptimistic] = React.useState<Record<string, number>>({});
  const completedSet = React.useMemo(() => new Set(completedIds), [completedIds]);

  // Prune optimistic entries once server props confirm completion
  React.useEffect(() => {
    setOptimistic((prev) => {
      const next: Record<string, number> = {};
      let changed = false;
      for (const [id, xp] of Object.entries(prev)) {
        if (completedSet.has(id)) {
          changed = true;
        } else {
          next[id] = xp;
        }
      }
      return changed ? next : prev;
    });
  }, [completedSet]);

  React.useEffect(() => {
    const onOptimistic = (event: Event) => {
      const { questId, state, xp = 0 } = (event as CustomEvent<OptimisticEventDetail>).detail ?? {};
      if (!questId) return;
      setOptimistic((prev) => {
        if (state === 'rollback') {
          if (!(questId in prev)) return prev;
          const copy = { ...prev };
          delete copy[questId];
          return copy;
        }
        if (completedSet.has(questId) || questId in prev) return prev;
        return { ...prev, [questId]: Math.max(0, xp) };
      });
    };
    window.addEventListener('phoenix:quest-optimistic', onOptimistic);
    return () => window.removeEventListener('phoenix:quest-optimistic', onOptimistic);
  }, [completedSet]);

  const unconfirmedEntries = Object.entries(optimistic).filter(([id]) => !completedSet.has(id));
  const doneCount = Math.min(total, initialDone + unconfirmedEntries.length);
  const xpTotal = initialXp + unconfirmedEntries.reduce((sum, [, xp]) => sum + xp, 0);

  return (
    <div className="num flex shrink-0 items-center gap-2 rounded-lg border border-[#222228] bg-[#111114] px-3 py-1.5 text-xs font-medium text-[#FAFAFA]">
      <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden />
      <span>
        {doneCount} / {total} Quests Done ·{' '}
        <span className="text-[#F97316]">+{xpTotal} XP today</span>
      </span>
    </div>
  );
}

'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, ChevronRight, Loader2, Pause, Play, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { api, ApiError } from '@/lib/client/api';
import type { CompletionResult } from '@/lib/server/quests';
import { isVerifiedFocusSession } from '@/lib/game/focus';
import { cn } from '@/lib/utils';
import { QuestCard, type QuestLite } from './QuestCard';
import { dispatchOptimisticQuest } from './DailyProgressPill';
import { useGame } from './GameProvider';

interface FocusTimerState {
  questId: string;
  questTitle: string;
  totalDurationSec: number;
  status: 'ready' | 'running' | 'paused';
  startedAt: number | null;
  remainingSec: number;
  date: string;
}

const FOCUS_STORAGE_KEY = 'phoenix.focus_timer.v1';
const FOCUS_PRESETS_MIN = [15, 25, 45] as const;

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function liveRemaining(t: FocusTimerState): number {
  if (t.status === 'running' && t.startedAt !== null) {
    return Math.max(0, t.remainingSec - Math.floor((Date.now() - t.startedAt) / 1000));
  }
  return Math.max(0, t.remainingSec);
}

export function QuestBoard({
  quests,
  today,
  campaignName = 'Focused Productivity',
  showInlineAdd = true,
  showMomentumReset = false,
  serverVerifiedFocus,
  limit,
}: {
  quests: QuestLite[];
  today?: string;
  campaignName?: string;
  showInlineAdd?: boolean;
  showMomentumReset?: boolean;
  serverVerifiedFocus?: Record<string, number>;
  limit?: number;
}) {
  const router = useRouter();
  const game = useGame();
  const dateKey = today ?? new Date().toISOString().slice(0, 10);
  const verifiedStorageKey = `phoenix.verified_focus:${dateKey}`;

  const [inFlight, setInFlight] = React.useState<Set<string>>(new Set());
  const [done, setDone] = React.useState<Set<string>>(new Set());
  const [showCompleted, setShowCompleted] = React.useState(false);

  const [newTitle, setNewTitle] = React.useState('');
  const [adding, setAdding] = React.useState(false);
  const [suggesting, setSuggesting] = React.useState(false);

  const [focus, setFocus] = React.useState<FocusTimerState | null>(null);
  const [displaySec, setDisplaySec] = React.useState<number>(25 * 60);
  const [verifiedFocus, setVerifiedFocus] = React.useState<Record<string, number>>({});
  const autoCompleteGuard = React.useRef<string | null>(null);

  const isDone = (q: QuestLite) => q.status === 'completed' || done.has(q.id);
  const allPending = quests.filter((q) => !isDone(q));
  const pending = limit ? allPending.slice(0, limit) : allPending;
  const finished = quests.filter(isDone);

  // Mutually exclusive priority groups: Main Quest -> Side Quests -> Daily Habits
  const mainQuests = pending.filter((q) => q.quest_type === 'main' || q.quest_type === 'boss_fight');
  const sideQuests = pending.filter((q) => q.quest_type === 'side' && !q.habit_id);
  const dailyHabits = pending.filter((q) => q.quest_type === 'daily_challenge' || (q.quest_type === 'side' && !!q.habit_id));

  // Hydrate verified focus badges (server wins + localStorage fallback) & active timer
  React.useEffect(() => {
    try {
      const savedVerifiedRaw = localStorage.getItem(verifiedStorageKey);
      const savedVerified = savedVerifiedRaw ? (JSON.parse(savedVerifiedRaw) as Record<string, number>) : {};
      const merged = { ...savedVerified, ...(serverVerifiedFocus ?? {}) };
      if (Object.keys(merged).length) {
        setVerifiedFocus(merged);
      }

      const raw = localStorage.getItem(FOCUS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as FocusTimerState;
      if (parsed.date !== dateKey) {
        localStorage.removeItem(FOCUS_STORAGE_KEY);
        return;
      }
      const stillPending = quests.some((q) => q.id === parsed.questId && q.status === 'pending');
      if (!stillPending) {
        localStorage.removeItem(FOCUS_STORAGE_KEY);
        return;
      }
      setFocus(parsed);
      setDisplaySec(liveRemaining(parsed));
    } catch {
      // Ignore malformed storage state
    }
  }, [dateKey, verifiedStorageKey, quests, serverVerifiedFocus]);

  const persistFocus = React.useCallback((next: FocusTimerState | null) => {
    setFocus(next);
    if (next) setDisplaySec(liveRemaining(next));
    try {
      if (next) localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(FOCUS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const recordVerifiedMinutes = React.useCallback(
    (questId: string, mins: number) => {
      setVerifiedFocus((prev) => {
        const next = { ...prev, [questId]: Math.max(1, mins) };
        try {
          localStorage.setItem(verifiedStorageKey, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [verifiedStorageKey],
  );

  const complete = React.useCallback(
    async (
      qId: string,
      opts?: {
        focusMinutes?: number;
        focusDurationSec?: number;
        focusReachedZero?: boolean;
        shortFocusNote?: boolean;
      },
    ) => {
      if (inFlight.has(qId) || done.has(qId)) return;
      const targetQuest = quests.find((q) => q.id === qId);
      const optimisticXp = targetQuest ? targetQuest.xp_reward * (targetQuest.double_xp ? 2 : 1) : 0;
      const prevFocus = focus?.questId === qId ? focus : null;
      const prevVerifiedMins = verifiedFocus[qId];

      // 0ms optimistic update: move quest to Completed, update counter, clear Focus bar
      setInFlight((s) => new Set(s).add(qId));
      setDone((s) => new Set(s).add(qId));
      dispatchOptimisticQuest({ questId: qId, state: 'pending_complete', xp: optimisticXp });
      if (opts?.focusMinutes !== undefined) {
        recordVerifiedMinutes(qId, opts.focusMinutes);
      }
      if (prevFocus) {
        persistFocus(null);
      }

      try {
        const r = await api<CompletionResult>('/api/quests/complete', {
          body: {
            questId: qId,
            ...(opts?.focusDurationSec !== undefined ? { focusDurationSec: opts.focusDurationSec } : {}),
            ...(opts?.focusReachedZero !== undefined ? { focusReachedZero: opts.focusReachedZero } : {}),
          },
        });
        if (r.verifiedFocus && r.focusMinutes) {
          recordVerifiedMinutes(qId, r.focusMinutes);
        }
        game.celebrate(r);
        if (opts?.shortFocusNote) {
          game.toast({
            tone: 'arcane',
            title: 'Quest completed (focus under 5m — logged as standard completion)',
          });
        }
        router.refresh();
      } catch (e) {
        if (e instanceof ApiError && (e.status === 409 || e.status === 410)) {
          if (e.status === 410) {
            setDone((s) => {
              const next = new Set(s);
              next.delete(qId);
              return next;
            });
            dispatchOptimisticQuest({ questId: qId, state: 'rollback' });
          }
          router.refresh();
          return;
        }
        // Roll back optimistic state cleanly on network / server failure
        setDone((s) => {
          const next = new Set(s);
          next.delete(qId);
          return next;
        });
        dispatchOptimisticQuest({ questId: qId, state: 'rollback' });
        setVerifiedFocus((prev) => {
          const next = { ...prev };
          if (prevVerifiedMins !== undefined) next[qId] = prevVerifiedMins;
          else delete next[qId];
          try {
            localStorage.setItem(verifiedStorageKey, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
        if (prevFocus) {
          persistFocus(prevFocus);
        }
        game.play('error');
        game.haptic('error');
        game.toast({ tone: 'ember', title: (e as Error).message });
      } finally {
        setInFlight((s) => {
          const next = new Set(s);
          next.delete(qId);
          return next;
        });
      }
    },
    [done, focus, game, inFlight, persistFocus, quests, recordVerifiedMinutes, router, verifiedFocus, verifiedStorageKey],
  );

  const finishActiveFocus = React.useCallback(
    (timer: FocusTimerState) => {
      const rem = liveRemaining(timer);
      const actualElapsedSec = Math.max(0, timer.totalDurationSec - rem);
      const reachedZero = rem === 0;
      const reportedDurationSec = reachedZero ? timer.totalDurationSec : actualElapsedSec;
      if (isVerifiedFocusSession(reportedDurationSec, reachedZero)) {
        const mins = reachedZero
          ? Math.round(timer.totalDurationSec / 60)
          : Math.max(5, Math.round(actualElapsedSec / 60));
        void complete(timer.questId, {
          focusMinutes: mins,
          focusDurationSec: reportedDurationSec,
          focusReachedZero: reachedZero,
        });
      } else {
        void complete(timer.questId, {
          focusDurationSec: reportedDurationSec,
          focusReachedZero: false,
          shortFocusNote: true,
        });
      }
    },
    [complete],
  );

  // Wall-clock tick for active Focus session
  React.useEffect(() => {
    if (!focus || focus.status !== 'running') return;
    const tick = () => {
      const rem = liveRemaining(focus);
      setDisplaySec(rem);
      if (rem === 0 && autoCompleteGuard.current !== focus.questId) {
        autoCompleteGuard.current = focus.questId;
        finishActiveFocus(focus);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [focus, finishActiveFocus]);

  function openFocusBar(q: QuestLite, minutes = 25, autoStart = false) {
    autoCompleteGuard.current = null;
    const sec = minutes * 60;
    persistFocus({
      questId: q.id,
      questTitle: q.title,
      totalDurationSec: sec,
      status: autoStart ? 'running' : 'ready',
      startedAt: autoStart ? Date.now() : null,
      remainingSec: sec,
      date: dateKey,
    });
  }

  function startOrResumeFocus() {
    if (!focus) return;
    persistFocus({
      ...focus,
      status: 'running',
      startedAt: Date.now(),
    });
  }

  function pauseFocus() {
    if (!focus || focus.status !== 'running') return;
    const rem = liveRemaining(focus);
    persistFocus({
      ...focus,
      status: 'paused',
      startedAt: null,
      remainingSec: rem,
    });
  }

  function setDurationPreset(mins: number) {
    if (!focus || focus.status !== 'ready') return;
    const sec = mins * 60;
    persistFocus({
      ...focus,
      totalDurationSec: sec,
      remainingSec: sec,
    });
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || adding || suggesting) return;
    setAdding(true);
    try {
      await api('/api/quests', { body: { title, type: 'side' } });
      setNewTitle('');
      game.play('click');
      game.toast({ tone: 'sage', title: 'Quest added' });
      router.refresh();
    } catch (err) {
      game.play('error');
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setAdding(false);
    }
  }

  async function handleAutoSuggest() {
    if (adding || suggesting) return;
    setSuggesting(true);
    const prompt = newTitle.trim() || campaignName;
    try {
      const res = await api<{ ok: boolean; message?: string }>('/api/quests/ai-generate', {
        body: { prompt },
      });
      if (newTitle.trim()) setNewTitle('');
      game.play('click');
      game.toast({ tone: 'sage', title: 'Quests suggested', body: res.message });
      router.refresh();
    } catch (err) {
      game.play('error');
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setSuggesting(false);
    }
  }

  // Shortest pending quest for 1-click Momentum Reset
  const shortestPending = allPending.length
    ? [...allPending].sort((a, b) => a.xp_reward - b.xp_reward)[0]
    : null;

  const groups = [
    { label: 'Main Quest', items: mainQuests },
    { label: 'Side Quests', items: sideQuests },
    { label: 'Daily Habits', items: dailyHabits },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="space-y-4">
      {/* ── Sticky Active Focus Bar ─────────────────────────────────── */}
      {focus && (
        <div
          role="region"
          aria-label="Active focus session"
          className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#F97316]/60 bg-[#111114]/95 px-3.5 py-2.5 backdrop-blur-md"
        >
          <div className="flex min-w-[200px] basis-full items-center gap-2.5 sm:basis-auto sm:flex-1">
            <span
              className={cn(
                'h-2 w-2 shrink-0 rounded-full bg-[#F97316]',
                focus.status === 'running' && 'animate-pulse',
              )}
              aria-hidden
            />
            <span className="line-clamp-1 flex-1 text-sm font-medium text-[#FAFAFA]">{focus.questTitle}</span>
            <span className="num ml-2 shrink-0 text-sm font-semibold text-[#F97316]">
              {formatClock(displaySec)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {focus.status === 'ready' && (
              <div className="mr-1 flex items-center rounded-md border border-[#222228] bg-[#18181C] p-0.5">
                {FOCUS_PRESETS_MIN.map((m) => {
                  const active = focus.totalDurationSec === m * 60;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationPreset(m)}
                      className={cn(
                        'num rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                        active ? 'bg-[#F97316] text-zinc-950' : 'text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {m}m
                    </button>
                  );
                })}
              </div>
            )}

            {focus.status === 'running' ? (
              <button
                type="button"
                onClick={pauseFocus}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#222228] bg-[#18181C] px-2.5 text-xs font-medium text-[#FAFAFA] hover:border-[#2E2E36]"
              >
                <Pause className="h-3 w-3" aria-hidden />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startOrResumeFocus}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[#F97316] px-2.5 text-xs font-semibold text-zinc-950 hover:bg-[#FB923C]"
              >
                <Play className="h-3 w-3 fill-current" aria-hidden />
                <span>{focus.status === 'paused' ? 'Resume' : 'Start'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => finishActiveFocus(focus)}
              disabled={inFlight.has(focus.questId)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#22C55E]/40 bg-[#22C55E]/15 px-2.5 text-xs font-semibold text-[#22C55E] hover:bg-[#22C55E]/25 disabled:opacity-50"
            >
              <Check className="h-3 w-3" aria-hidden />
              <span>Finish &amp; Claim XP</span>
            </button>

            <button
              type="button"
              onClick={() => persistFocus(null)}
              aria-label="Cancel focus session"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-[#71717A] hover:bg-[#18181C] hover:text-[#FAFAFA]"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Zero-Punishment Comeback Banner (Momentum Reset) ────────── */}
      {showMomentumReset && shortestPending && !focus && (
        <div
          role="region"
          aria-label="Momentum reset"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2E2E36] bg-[#18181C] px-4 py-3"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" aria-hidden />
            <div>
              <p className="text-xs font-semibold text-[#FAFAFA]">Momentum Reset</p>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Yesterday slipped. Finish 1 quest today to restart your streak—start with a 15-minute focus block.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openFocusBar(shortestPending, 15, true)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#F97316] px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#FB923C]"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden />
            <span>Start 15m Focus</span>
          </button>
        </div>
      )}

      {/* ── Inline Add Input ────────────────────────────────────────── */}
      {showInlineAdd && (
        <form
          onSubmit={handleQuickAdd}
          className="flex items-center gap-2 rounded-lg border border-[#222228] bg-[#18181C] px-3 py-1.5 transition-colors focus-within:border-[#F97316]"
        >
          <Plus className="h-4 w-4 shrink-0 text-[#71717A]" aria-hidden />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={160}
            disabled={adding || suggesting}
            placeholder="Add a quest for today... (Enter to save)"
            className="h-7 flex-1 bg-transparent text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
          />
          {newTitle.trim() && (
            <button
              type="submit"
              disabled={adding || suggesting}
              className="rounded-md bg-[#F97316] px-2.5 py-1 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#FB923C] disabled:opacity-50"
            >
              {adding ? 'Adding...' : 'Add'}
            </button>
          )}
          <button
            type="button"
            onClick={handleAutoSuggest}
            disabled={adding || suggesting}
            title="Auto-suggest quests"
            aria-label="Auto-suggest quests"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#222228] bg-[#111114] text-[#A1A1AA] transition-colors hover:border-[#F97316] hover:text-[#F97316] disabled:opacity-50"
          >
            {suggesting ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F97316]" /> : <Sparkles className="h-3.5 w-3.5" />}
          </button>
        </form>
      )}

      {/* ── Grouped Priority Quest List ─────────────────────────────── */}
      {groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#222228] bg-[#111114]/60 px-6 py-8 text-center">
          <p className="text-sm font-medium text-[#FAFAFA]">
            {quests.length === 0 ? 'No quests on today\'s board yet.' : 'All pending quests completed.'}
          </p>
          <p className="mt-1 text-xs text-[#71717A]">
            Type a task above and press Enter, or click the sparkle icon to auto-suggest.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label} className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="label-caps">{g.label}</h2>
                <span className="num text-[11px] text-[#71717A]">{g.items.length}</span>
              </div>
              <div className="space-y-1.5">
                {g.items.map((q) => (
                  <QuestCard
                    key={q.id}
                    quest={q}
                    done={false}
                    busy={inFlight.has(q.id)}
                    isFocused={focus?.questId === q.id}
                    onComplete={() => void complete(q.id)}
                    onFocus={() => openFocusBar(q, 25, false)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {finished.length > 0 && (
        <div className="border-t border-[#222228] pt-3">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#A1A1AA]"
          >
            {showCompleted ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Completed ({finished.length})</span>
          </button>
          {showCompleted && (
            <div className="mt-2 space-y-1.5">
              {finished.map((q) => (
                <QuestCard
                  key={q.id}
                  quest={q}
                  done
                  busy={false}
                  verifiedMinutes={verifiedFocus[q.id] ?? null}
                  onComplete={() => {}}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

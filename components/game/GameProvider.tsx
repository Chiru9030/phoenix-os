'use client';
import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, CheckCircle2, Flame, Info, Skull, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { playSfx, type Sfx } from '@/lib/audio/sfx';
import { triggerHaptic, type HapticTone } from '@/lib/audio/haptics';
import { track } from '@/lib/client/analytics';
import { STAT_LABELS, type StatName } from '@/lib/types';
import type { CompletionResult } from '@/lib/server/quests';

type Tone = 'gold' | 'arcane' | 'sage' | 'ember';
interface ToastItem { id: number; title: string; body?: string; tone: Tone }
type Moment =
  | { kind: 'level'; level: number; points: number }
  | { kind: 'boss'; name: string; xp: number; gold: number; item?: string }
  | { kind: 'chapter'; title: string; gold: number; item?: string };

interface Ctx {
  sound: boolean;
  haptics: boolean;
  play: (s: Sfx) => void;
  haptic: (h?: HapticTone) => void;
  toast: (t: Omit<ToastItem, 'id'>) => void;
  celebrate: (r: CompletionResult) => void;
  reward: (r: { xp?: number; gold?: number; label: string; level?: number; points?: number; achievements?: string[] }) => void;
}

const GameCtx = React.createContext<Ctx | null>(null);
export const useGame = () => {
  const c = React.useContext(GameCtx);
  if (!c) throw new Error('useGame must be used inside <GameProvider>');
  return c;
};

const TONE: Record<Tone, string> = {
  gold: 'border-[#F97316]/50 bg-[#18181C] text-[#FB923C]',
  arcane: 'border-[#2E2E36] bg-[#18181C] text-[#FAFAFA]',
  sage: 'border-[#22C55E]/50 bg-[#18181C] text-[#4ADE80]',
  ember: 'border-[#EF4444]/50 bg-[#18181C] text-[#F87171]',
};

const TONE_ICON: Record<Tone, React.ReactNode> = {
  gold: <TrendingUp className="h-4 w-4" />,
  arcane: <Award className="h-4 w-4" />,
  sage: <CheckCircle2 className="h-4 w-4" />,
  ember: <Skull className="h-4 w-4" />,
};

async function subtleCelebrationBurst(colors: string[]) {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { default: fire } = await import('canvas-confetti');
  fire({
    colors,
    disableForReducedMotion: true,
    particleCount: 45,
    spread: 60,
    ticks: 160,
    gravity: 1.0,
    scalar: 0.9,
    origin: { y: 0.6 },
  });
}

export function GameProvider({
  soundEnabled,
  hapticsEnabled = false,
  children,
}: {
  soundEnabled: boolean;
  hapticsEnabled?: boolean;
  children: React.ReactNode;
}) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const [moments, setMoments] = React.useState<Moment[]>([]);
  const idRef = React.useRef(0);

  const play = React.useCallback((s: Sfx) => playSfx(s, soundEnabled), [soundEnabled]);
  const haptic = React.useCallback((h: HapticTone = 'light') => triggerHaptic(h, hapticsEnabled), [hapticsEnabled]);
  const toast = React.useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = ++idRef.current;
    setToasts((x) => [...x.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 4500);
  }, []);
  const pushMoment = (m: Moment) => setMoments((x) => [...x, m]);

  const celebrate = React.useCallback(
    (r: CompletionResult) => {
      play('complete');
      haptic('success');
      const stats = (Object.entries(r.stats) as [StatName, number][])
        .filter(([, v]) => v > 0)
        .map(([s, v]) => `${STAT_LABELS[s]} +${Math.round(v * 10) / 10}`)
        .join(' · ');
      toast({ tone: 'sage', title: `+${r.xp} XP · +${r.gold} Gold`, body: [stats, ...r.bonuses].filter(Boolean).join(' · ') });
      if (r.dayCleared) toast({ tone: 'gold', title: 'All daily quests cleared', body: `Bonus: +${r.dayCleared.xp} XP, +${r.dayCleared.gold} Gold` });
      if (r.progress.streak?.freezeUsed) toast({ tone: 'sage', title: 'Streak freeze active', body: 'Missed day covered.' });
      if (r.progress.streak?.freezeEarned) toast({ tone: 'sage', title: 'Streak freeze earned', body: '+1 freeze token unlocked.' });

      for (const b of r.bosses) {
        if (b.defeated) {
          pushMoment({ kind: 'boss', name: b.name, xp: b.rewards?.xp ?? 0, gold: b.rewards?.gold ?? 0, item: b.rewards?.itemName });
        } else {
          toast({ tone: 'ember', title: `${b.name}: -${b.damage} HP`, body: `${b.currentHp} / ${b.maxHp} HP remaining` });
        }
      }

      for (const a of r.awards.achievements) {
        toast({ tone: 'arcane', title: `Milestone: ${a.name}`, body: a.description });
      }
      for (const c of r.awards.chapters) pushMoment({ kind: 'chapter', title: c.title, gold: c.rewardGold, item: c.itemName });
      if (r.progress.leveledUp) pushMoment({ kind: 'level', level: r.progress.levelAfter, points: r.progress.skillPointsGained });
      track('quest_completed', { type: r.quest.type, xp: r.xp, leveled_up: r.progress.leveledUp });
    },
    [play, haptic, toast],
  );

  const reward = React.useCallback<Ctx['reward']>(
    (r) => {
      play('coin');
      haptic('medium');
      toast({ tone: 'gold', title: r.label, body: [r.xp ? `+${r.xp} XP` : '', r.gold ? `+${r.gold} Gold` : ''].filter(Boolean).join(' · ') });
      for (const a of r.achievements ?? []) toast({ tone: 'arcane', title: `Milestone: ${a}` });
      if (r.level) pushMoment({ kind: 'level', level: r.level, points: r.points ?? 0 });
    },
    [play, haptic, toast],
  );

  const current = moments[0];
  React.useEffect(() => {
    if (!current) return;
    if (current.kind === 'level') {
      play('levelup');
      haptic('levelup');
      void subtleCelebrationBurst(['#F97316', '#FB923C', '#FAFAFA']);
      track('level_up', { level: current.level });
    } else if (current.kind === 'boss') {
      play('boss');
      haptic('levelup');
      void subtleCelebrationBurst(['#EF4444', '#F97316', '#FAFAFA']);
    } else if (current.kind === 'chapter') {
      play('achievement');
    }
  }, [current, play, haptic]);

  const value = React.useMemo<Ctx>(
    () => ({ sound: soundEnabled, haptics: hapticsEnabled, play, haptic, toast, celebrate, reward }),
    [soundEnabled, hapticsEnabled, play, haptic, toast, celebrate, reward],
  );

  return (
    <GameCtx.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 bottom-20 z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-5 md:right-5 md:items-end"
        role="status"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex w-full max-w-sm gap-3 rounded-lg border px-3.5 py-2.5 shadow-lg ${TONE[t.tone]}`}
            >
              <div className="mt-0.5 shrink-0">{TONE_ICON[t.tone]}</div>
              <div className="min-w-0">
                <p className="num text-xs font-semibold">{t.title}</p>
                {t.body && <p className="mt-0.5 text-[11px] text-[#A1A1AA]">{t.body}</p>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {current && (
          <motion.div
            key={moments.length + current.kind}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label="Milestone"
          >
            <motion.div
              initial={{ scale: 0.94, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-md rounded-xl border border-[#222228] bg-[#111114] p-7 text-center"
            >
              {current.kind === 'level' && (
                <>
                  <TrendingUp className="mx-auto h-8 w-8 text-[#F97316]" aria-hidden />
                  <p className="label-caps mt-3">Level up</p>
                  <p className="num mt-1 text-6xl font-bold text-[#F97316]">{current.level}</p>
                  <p className="mt-2 text-sm text-[#A1A1AA]">
                    Progression updated.
                    {current.points > 0 && (
                      <>
                        {' '}
                        <span className="font-semibold text-[#FAFAFA]">+{current.points} skill point{current.points > 1 ? 's' : ''}</span> earned.
                      </>
                    )}
                  </p>
                </>
              )}
              {current.kind === 'boss' && (
                <>
                  <Skull className="mx-auto h-8 w-8 text-[#EF4444]" aria-hidden />
                  <p className="label-caps mt-3 text-[#F87171]">Weekly target defeated</p>
                  <p className="mt-1 text-xl font-semibold text-[#FAFAFA]">{current.name}</p>
                  <p className="num mt-3 text-base text-[#22C55E]">
                    +{current.xp} XP · +{current.gold} Gold
                  </p>
                  {current.item && <p className="mt-1 text-xs text-[#A1A1AA]">Drop: {current.item}</p>}
                </>
              )}
              {current.kind === 'chapter' && (
                <>
                  <Flame className="mx-auto h-8 w-8 text-[#F97316]" aria-hidden />
                  <p className="label-caps mt-3">Milestone unlocked</p>
                  <p className="mt-1 text-xl font-semibold text-[#FAFAFA]">{current.title}</p>
                  {current.gold > 0 && <p className="num mt-2 text-sm text-[#F97316]">+{current.gold} Gold</p>}
                </>
              )}
              <Button
                variant="primary"
                className="mt-6 w-full"
                onClick={() => {
                  setMoments((m) => m.slice(1));
                  play('click');
                }}
                autoFocus
              >
                <Info className="hidden" />
                Continue
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </GameCtx.Provider>
  );
}

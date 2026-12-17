import { Gift, PartyPopper, Sparkles, Skull, Coins, Zap } from 'lucide-react';
import { EVENT_TITLES } from '@/lib/game/events';
import type { RandomEventType } from '@/lib/types';
import { LuckyWheel } from './LuckyWheel';

const ICON: Record<RandomEventType, React.ReactNode> = {
  double_xp: <Zap />,
  secret_quest: <Sparkles />,
  treasure_chest: <Coins />,
  lucky_spin: <Gift />,
  hidden_boss: <Skull />,
  weekend_festival: <PartyPopper />,
};

export function EventBanner({ event }: { event: { event_type: RandomEventType; description: string; resolved: boolean } }) {
  return (
    <section
      className="rounded-xl border border-[#F97316]/30 bg-[#111114] px-4 py-3"
      aria-label="Daily modifier"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#222228] bg-[#18181C] text-[#F97316] [&>svg]:h-4 [&>svg]:w-4"
          aria-hidden
        >
          {ICON[event.event_type]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#F97316]">
            {EVENT_TITLES[event.event_type]}
          </p>
          <p className="text-xs text-[#A1A1AA]">{event.description}</p>
        </div>
        {event.event_type === 'lucky_spin' && !event.resolved && <LuckyWheel />}
        {event.event_type === 'lucky_spin' && event.resolved && (
          <span className="text-xs text-[#71717A]">Spin claimed</span>
        )}
      </div>
    </section>
  );
}

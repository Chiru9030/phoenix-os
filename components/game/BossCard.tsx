import { Crosshair, Timer } from 'lucide-react';
import { Badge, Bar } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export interface BossLite {
  id: string;
  name: string;
  description: string;
  difficulty: 'normal' | 'hard' | 'very_hard' | 'legendary';
  max_hp: number;
  current_hp: number;
  xp_reward: number;
  gold_reward: number;
  item_reward_key: string | null;
  is_hidden: boolean;
  expires_at: string | null;
}

function timeLeft(iso: string | null) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'Ending soon';
  const h = Math.floor(ms / 3_600_000);
  return h >= 48 ? `${Math.floor(h / 24)}d left` : `${h}h left`;
}

export function BossCard({ boss, compact }: { boss: BossLite; compact?: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round((boss.current_hp / Math.max(1, boss.max_hp)) * 100)));
  const left = timeLeft(boss.expires_at);

  return (
    <section
      className="rounded-xl border border-[#222228] bg-[#111114] p-4"
      aria-label={`Weekly Boss: ${boss.name}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Crosshair className="h-3.5 w-3.5 text-[#EF4444]" aria-hidden />
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#EF4444]">
            {boss.is_hidden ? 'Bonus Target' : 'Weekly Boss'}
          </span>
        </div>
        {left && (
          <Badge tone="muted" className="num gap-1 text-[10px]">
            <Timer className="h-3 w-3" aria-hidden />
            {left}
          </Badge>
        )}
      </div>

      <h3 className={cn('mt-2 font-semibold tracking-tight text-[#FAFAFA]', compact ? 'text-sm' : 'text-base')}>
        {boss.name}
      </h3>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-[#71717A]">HP</span>
          <span className="num font-medium text-[#FAFAFA]">
            {boss.current_hp.toLocaleString()} / {boss.max_hp.toLocaleString()}
          </span>
        </div>
        <Bar value={boss.current_hp} max={boss.max_hp} tone="ember" label={`${boss.name} HP ${pct}%`} className="h-2" />
        <p className="mt-2 text-xs text-[#71717A]">Complete quests to deal damage.</p>
      </div>
    </section>
  );
}

import Link from 'next/link';
import { Flame } from 'lucide-react';
import { crestTier } from '@/lib/game/xp';
import type { PlayerView } from '@/lib/server/view';
import { SideNav, BottomTabs } from './NavLinks';
import { MobileMenu } from './MobileMenu';
import { NotificationsBell, type Notif } from './NotificationsBell';

export function Logo() {
  return (
    <Link href="/dashboard" className="flex shrink-0 items-center gap-2 whitespace-nowrap px-1 sm:gap-2.5 sm:px-2">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#F97316]/40 bg-[#F97316]/10 text-[#F97316]">
        <Flame className="h-4 w-4" aria-hidden />
      </span>
      <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
        Phoenix <span className="text-[#F97316]">OS</span>
      </span>
    </Link>
  );
}

export function AppShell({ view, notifications, children }: { view: PlayerView; notifications: Notif[]; children: React.ReactNode }) {
  const xpPct = Math.max(0, Math.min(100, Math.round((view.currentXp / Math.max(1, view.xpToNext)) * 100)));
  const rankTier = crestTier(view.level);
  const s = view.streak;

  return (
    <div className="min-h-dvh bg-[#09090B] text-[#FAFAFA] md:grid md:grid-cols-[14rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-[#222228] bg-[#09090B] px-3 py-4 md:flex">
        <Logo />
        <SideNav />
        <div className="mt-auto border-t border-[#222228] px-2 pt-3">
          <p className="truncate text-xs font-medium text-[#FAFAFA]">{view.name}</p>
          <p className="text-[11px] text-[#71717A]">{view.campaign?.name ?? 'General Track'}</p>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-[#222228] bg-[#09090B]/90 backdrop-blur-md">
          <div className="mx-auto flex h-12 max-w-6xl items-center gap-3 px-4 md:px-8">
            <MobileMenu />

            {/* Single-line telemetry bar: LVL + 4px XP bar + Streak + Rank */}
            <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
              <span className="num shrink-0 text-xs font-semibold text-[#FAFAFA]">
                LVL {view.level}
              </span>

              <div
                className="relative h-1 w-24 shrink-0 overflow-hidden rounded-full bg-[#222228] sm:w-40"
                role="progressbar"
                aria-valuenow={xpPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${view.currentXp} / ${view.xpToNext} XP to next level`}
                title={`${view.currentXp} / ${view.xpToNext} XP (${xpPct}%)`}
              >
                <div className="h-full rounded-full bg-[#F97316] transition-[width] duration-300" style={{ width: `${xpPct}%` }} />
              </div>

              <span
                className="num hidden shrink-0 items-center gap-1 text-xs font-medium text-[#A1A1AA] sm:inline-flex"
                title={`Best streak: ${s.longest}d · Freezes: ${s.freezeTokens}`}
              >
                <Flame
                  className={`h-3.5 w-3.5 ${s.state === 'safe' || s.state === 'at_risk' ? 'text-[#F97316]' : 'text-[#71717A]'}`}
                  aria-hidden
                />
                <span>Streak: <strong className="font-semibold text-[#FAFAFA]">{s.current}d</strong></span>
              </span>

              <span className="num ml-auto shrink-0 rounded-md border border-[#222228] bg-[#18181C] px-2 py-0.5 text-[11px] font-medium text-[#A1A1AA] sm:ml-0">
                Rank {rankTier}
                <span className="hidden sm:inline"> · {view.characterClass}</span>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <NotificationsBell items={notifications} />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-24 pt-5 md:px-8 md:pb-10">{children}</main>
      </div>

      <BottomTabs />
    </div>
  );
}

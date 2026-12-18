import Link from 'next/link';
import { ArrowRight, Check, GitBranch, Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/layout/AppShell';
import { supabaseConfigured } from '@/lib/env';
import { currentUser } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

const DIFFERENTIATORS = [
  {
    icon: Play,
    title: 'Inline Focus Sessions',
    body: 'Start a 15/25/45m block directly on any quest to earn verified XP—no tab-switching.',
  },
  {
    icon: GitBranch,
    title: 'GitHub Proof-of-Work',
    body: 'Connect your GitHub handle to auto-verify coding quests from real daily commits.',
  },
  {
    icon: RotateCcw,
    title: 'Zero-Guilt Momentum',
    body: 'Miss a day and Phoenix triggers a 15-minute Recovery Protocol instead of punishing you into quitting.',
  },
];

const PILLARS_PREVIEW = [
  { label: 'Build', score: 24, pct: 75 },
  { label: 'Mind', score: 18, pct: 56 },
  { label: 'Body', score: 15, pct: 47 },
  { label: 'Discipline', score: 21, pct: 66 },
];

export default async function Landing() {
  const user = supabaseConfigured() ? await currentUser() : null;

  return (
    <div className="min-h-dvh bg-[#09090B] text-[#FAFAFA]">
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-[#222228] px-4 py-4 md:px-8">
        <Logo />
        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {user ? (
            <Button asChild variant="primary" size="sm" className="whitespace-nowrap">
              <Link href="/dashboard">Open Today</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="whitespace-nowrap">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap">
                <Link href="/signup">
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Start in 30 seconds</span>
                </Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 md:px-8 md:py-16">
        {/* ── Hero ─────────────────────────────────────────────────── */}
        <section className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr]">
          <div className="space-y-6">
            <span className="num inline-flex items-center rounded-md border border-[#F97316]/30 bg-[#F97316]/10 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-[#F97316]">
              EXECUTION HUD · PROOF-OF-WORK TRACKING
            </span>

            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-[#FAFAFA] sm:text-5xl">
              Stop checking hollow boxes. Prove the work.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#A1A1AA]">
              A high-contrast daily execution system with inline focus sessions, live GitHub commit verification, and a tactical AI that adapts when you slip.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {user ? (
                <Button asChild variant="primary" size="lg">
                  <Link href="/dashboard">
                    <span>Open Today&apos;s Board</span>
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild variant="primary" size="lg">
                    <Link href="/signup">
                      <span>Start in 30 seconds</span>
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href="/login">Sign in</Link>
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* ── Authentic Static /dashboard Today HUD Mockup ────────── */}
          <div
            aria-label="Phoenix OS Today board preview"
            className="rounded-xl border border-[#222228] bg-[#111114] p-4 shadow-sm sm:p-5"
          >
            {/* Top strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222228] pb-3">
              <div>
                <p className="label-caps text-[#A1A1AA]">Today · Placement &amp; Coding</p>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Streak active. Lowest pillar: Body — lock in one focused build sprint first.
                </p>
              </div>
              <span className="num inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-1 text-[11px] font-medium text-[#22C55E]">
                <GitBranch className="h-3 w-3" aria-hidden />
                <span>3 commits synced today</span>
              </span>
            </div>

            {/* Active Focus Bar */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F97316]/60 bg-[#18181C] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#F97316]" aria-hidden />
                <span className="truncate text-xs font-medium text-[#FAFAFA]">Ship API rate limiter &amp; unit tests</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="num text-xs font-semibold text-[#F97316]">Focus 25:00</span>
                <span className="inline-flex h-6 items-center gap-1 rounded border border-[#222228] bg-[#111114] px-2 text-[11px] text-[#FAFAFA]">
                  <Pause className="h-2.5 w-2.5" aria-hidden />
                  <span>Pause</span>
                </span>
              </div>
            </div>

            {/* Quest Rows */}
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#222228] border-l-2 border-l-[#F97316] bg-[#18181C] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#FAFAFA]">Ship API rate limiter &amp; unit tests</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="num rounded bg-[#111114] px-1.5 py-0.5 text-[10px] text-[#A1A1AA]">CODE</span>
                    <span className="num text-[11px] text-[#F97316]">MAIN QUEST · ACTIVE</span>
                  </div>
                </div>
                <span className="num shrink-0 text-xs font-semibold text-[#F97316]">+120 XP</span>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#222228] bg-[#18181C] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#22C55E] bg-[#22C55E]">
                    <Check className="h-2.5 w-2.5 text-zinc-950" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-[#71717A] line-through">Solve 3 graph traversal problems</p>
                    <span className="num text-[10px] text-[#22C55E]">Verified Focus · 25m</span>
                  </div>
                </div>
                <span className="num shrink-0 text-xs text-[#22C55E]">+90 XP</span>
              </div>
            </div>

            {/* 4 Core Pillars */}
            <div className="mt-4 rounded-lg border border-[#222228] bg-[#09090B] p-3">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="label-caps">4 Core Pillars</span>
                <span className="num text-[11px] text-[#A1A1AA]">LVL 6 · Streak 9d</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {PILLARS_PREVIEW.map((p) => (
                  <div key={p.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#A1A1AA]">{p.label}</span>
                      <span className="num font-medium text-[#FAFAFA]">{p.score}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#18181C]">
                      <div className="h-full rounded-full bg-[#F97316]" style={{ width: `${p.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Three Differentiators ────────────────────────────────── */}
        <section className="grid gap-4 border-t border-[#222228] pt-8 md:grid-cols-3">
          {DIFFERENTIATORS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-xl border border-[#222228] bg-[#111114] p-5">
                <div className="flex items-center gap-2 text-[#F97316]">
                  <Icon className="h-4 w-4" aria-hidden />
                  <h2 className="text-sm font-semibold text-[#FAFAFA]">{item.title}</h2>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">{item.body}</p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}

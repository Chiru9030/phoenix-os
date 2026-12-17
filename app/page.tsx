import Link from 'next/link';
import { ArrowRight, Check, CheckSquare, Crosshair, Flame, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/layout/AppShell';
import { supabaseConfigured } from '@/lib/env';
import { currentUser } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

const FEATURES = [
  {
    icon: CheckSquare,
    title: 'Priority-Ordered Daily Quests',
    body: 'Start every morning with your Main Quest highlighted, followed by Side Quests and recurring Daily Habits. Zero list clutter.',
  },
  {
    icon: Layers,
    title: '4 Core Execution Pillars',
    body: 'Every finished task rolls up into four measurable pillars—Build, Mind, Body, and Discipline—instead of vanity checkboxes.',
  },
  {
    icon: Crosshair,
    title: 'Weekly Targets & Streaks',
    body: 'Every completed quest chips away at your weekly target and protects your active streak with automatic Streak Freeze logic.',
  },
];

const PREVIEW_ITEMS = [
  { title: 'Ship API rate limiter & tests', tag: 'CODE', xp: '+100 XP', main: true, done: true },
  { title: 'Deep work: System architecture spec', tag: 'MIND', xp: '+80 XP', main: false, done: false },
  { title: '45m strength training', tag: 'BODY', xp: '+50 XP', main: false, done: false },
];

export default async function Landing() {
  const user = supabaseConfigured() ? await currentUser() : null;
  return (
    <div className="min-h-dvh bg-[#09090B] text-[#FAFAFA]">
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-[#222228] px-4 py-4 md:px-8">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Button asChild variant="primary">
              <Link href="/dashboard">Open Today</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild variant="primary">
                <Link href="/signup">Get started</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 md:grid-cols-[1.15fr_1fr] md:px-8 md:pt-20">
          <div>
            <p className="label-caps text-[#F97316]">Personal Execution System</p>
            <h1 className="mt-3 text-4xl font-bold leading-[1.08] tracking-tight text-[#FAFAFA] md:text-5xl">
              Your life is the game.
              <br />
              <span className="text-[#F97316]">Execution is the scoreboard.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#A1A1AA]">
              Phoenix OS turns your real goals and daily habits into a focused execution board—with quantified XP progression, weekly targets, and zero noise.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="primary" size="lg">
                <Link href={user ? '/dashboard' : '/signup'}>
                  {user ? 'Go to Today' : 'Create profile'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-[#222228] bg-[#111114] p-5">
            <div className="flex items-center justify-between border-b border-[#222228] pb-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="num font-semibold text-[#FAFAFA]">LVL 14</span>
                <span className="text-[#71717A]">·</span>
                <span className="num flex items-center gap-1 text-[#F97316]">
                  <Flame className="h-3.5 w-3.5" aria-hidden />
                  18d
                </span>
              </div>
              <span className="num rounded border border-[#222228] bg-[#18181C] px-2 py-0.5 text-[11px] text-[#A1A1AA]">
                1 / 3 Done · +100 XP
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {PREVIEW_ITEMS.map((item) => (
                <div
                  key={item.title}
                  className={`flex items-center gap-3 rounded-lg border border-[#222228] bg-[#09090B] px-3 py-2.5 ${
                    item.main ? 'border-l-2 border-l-[#F97316]' : ''
                  } ${item.done ? 'opacity-55' : ''}`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      item.done
                        ? 'border-[#22C55E]/60 bg-[#22C55E]/15 text-[#22C55E]'
                        : 'border-[#2E2E36] bg-[#18181C]'
                    }`}
                  >
                    {item.done && <Check className="h-3 w-3" />}
                  </span>
                  <span className={`flex-1 truncate text-xs font-medium ${item.done ? 'line-through text-[#71717A]' : 'text-[#FAFAFA]'}`}>
                    {item.title}
                  </span>
                  <span className="rounded border border-[#222228] bg-[#18181C] px-1.5 py-0.5 text-[10px] font-semibold text-[#A1A1AA]">
                    {item.tag}
                  </span>
                  <span className={`num text-[11px] font-medium ${item.done ? 'text-[#71717A]' : 'text-[#F97316]'}`}>
                    {item.xp}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-[#222228] bg-[#111114]/50">
          <div className="mx-auto grid max-w-6xl gap-5 px-4 py-14 md:grid-cols-3 md:px-8">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-xl border border-[#222228] bg-[#111114] p-5">
                <Icon className="h-5 w-5 text-[#F97316]" aria-hidden />
                <h2 className="mt-3 text-base font-semibold text-[#FAFAFA]">{title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

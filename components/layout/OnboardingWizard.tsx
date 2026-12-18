'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, GitBranch, Rocket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/primitives';
import { api } from '@/lib/client/api';
import type { Difficulty } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface CampaignOpt {
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
}

const GITHUB_HANDLE_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

interface TrackMeta {
  label: string;
  summary: string;
  tag: string;
  examples: [string, string, string];
}

const TRACK_META: Record<string, TrackMeta> = {
  placement: {
    label: 'Placement & Coding',
    summary: 'DSA problem sets, interview prep, GitHub repos & system design.',
    tag: 'CODE',
    examples: [
      'Solve 15 DSA problems & ship portfolio update',
      'Finish 2 timed mock interviews & review solutions',
      'Complete backend API service & push clean README',
    ],
  },
  startup: {
    label: 'Ship a Project / Startup',
    summary: 'Build sprints, product launches, deployments & user feedback loops.',
    tag: 'BUILD',
    examples: [
      'Ship v1 landing page & onboard 5 test users',
      'Finish core checkout flow & deploy to production',
      'Record product demo & publish launch changelog',
    ],
  },
  fitness: {
    label: 'Strength & Fitness',
    summary: 'Structured workouts, progressive overload, nutrition & sleep consistency.',
    tag: 'BODY',
    examples: [
      'Complete 4 strength sessions & hit 120g protein daily',
      'Run 20km total this week & stretch post-session',
      'Lock in 7.5h sleep window for 5 straight nights',
    ],
  },
  exam: {
    label: 'Exam Sprint',
    summary: 'Timed practice sets, active recall, revision cycles & mock analysis.',
    tag: 'MIND',
    examples: [
      'Finish 3 full timed mock exams & error log',
      'Complete active-recall flashcards for 4 core chapters',
      'Review past 5-year weak topics & formula sheet',
    ],
  },
  upsc: {
    label: 'Exam Sprint',
    summary: 'Timed practice sets, active recall, revision cycles & mock analysis.',
    tag: 'MIND',
    examples: [
      'Finish 3 full timed mock exams & error log',
      'Complete active-recall revision for 4 core modules',
      'Write 10 timed answer scripts & analyze gaps',
    ],
  },
  general: {
    label: 'Balanced Execution',
    summary: 'Deep work sprints across code, reading, health & daily habits.',
    tag: 'SYSTEM',
    examples: [
      'Protect 90m morning deep-work blocks Mon–Fri',
      'Clear weekly project backlog & maintain 4 workouts',
      'Finish book chapters + ship personal workflow cleanup',
    ],
  },
};

const DAILY_PACES: { value: Difficulty; label: string; detail: string }[] = [
  { value: 'gentle', label: '2–3 quests/day', detail: 'Focused default' },
  { value: 'normal', label: '4–5 quests/day', detail: 'Standard output' },
  { value: 'hardcore', label: '6+ quests/day', detail: 'High volume (+15% XP)' },
];

export function OnboardingWizard({
  campaigns,
  defaultName = '',
}: {
  campaigns: CampaignOpt[];
  defaultName?: string;
}) {
  const router = useRouter();
  const [step, setStep] = React.useState<0 | 1>(0);
  const [name, setName] = React.useState(defaultName.slice(0, 24));
  const [githubUsername, setGithubUsername] = React.useState('');
  const [firstGoal, setFirstGoal] = React.useState('');
  const [difficulty, setDifficulty] = React.useState<Difficulty>('gentle');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  // Build ordered 5 core track choices from DB campaigns (preserving valid campaign slugs)
  const tracks = React.useMemo(() => {
    const bySlug = new Map(campaigns.map((c) => [c.slug, c]));
    const preferred = ['placement', 'startup', 'fitness', bySlug.has('exam') ? 'exam' : 'upsc', 'general'];
    const resolved = preferred.filter((slug) => bySlug.has(slug));
    if (resolved.length > 0) return resolved;
    return campaigns.map((c) => c.slug);
  }, [campaigns]);

  const [campaign, setCampaign] = React.useState(() => (tracks.includes('placement') ? 'placement' : tracks[0] ?? 'general'));

  const nameClean = name.trim();
  const nameValid = nameClean.length >= 2 && nameClean.length <= 24;
  const ghClean = githubUsername.trim();
  const ghValid = ghClean === '' || GITHUB_HANDLE_RE.test(ghClean);
  const meta = TRACK_META[campaign] ?? TRACK_META.general;

  function goToStepTwo(e: React.FormEvent) {
    e.preventDefault();
    if (!nameValid) {
      setError('Enter a display name or handle (2–24 characters).');
      return;
    }
    if (!ghValid) {
      setError('GitHub username may only contain letters, numbers, or single hyphens.');
      return;
    }
    setError('');
    setStep(1);
  }

  async function launch(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api('/api/onboarding', {
        body: {
          name: nameClean,
          campaignSlug: campaign,
          difficulty,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          ...(ghClean ? { githubUsername: ghClean } : {}),
          ...(firstGoal.trim() ? { firstGoal: firstGoal.trim() } : {}),
        },
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-2xl space-y-5">
      {/* 2-step slim progress header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-1 gap-2">
          <div className="h-1 flex-1 rounded-full bg-[#F97316]" />
          <div className={cn('h-1 flex-1 rounded-full transition-colors', step === 1 ? 'bg-[#F97316]' : 'bg-[#222228]')} />
        </div>
        <span className="num text-xs font-medium text-[#A1A1AA]">
          {step === 0 ? '01 / 02' : '02 / 02'}
        </span>
      </div>

      {step === 0 ? (
        <form onSubmit={goToStepTwo} className="card space-y-6 p-6 sm:p-7">
          <div>
            <p className="label-caps text-[#F97316]">Step 1 · Setup (~10s)</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#FAFAFA]">Pick Your Track</h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Choose your primary focus so today&apos;s quests and tactical prompts match your work.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <Label htmlFor="onboarding-name">Name / Handle</Label>
              <Input
                id="onboarding-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                placeholder="e.g., Alex or alex_dev"
                autoFocus
              />
            </div>

            <div>
              <Label>Primary Track</Label>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                {tracks.map((slug) => {
                  const t = TRACK_META[slug] ?? TRACK_META.general;
                  const active = campaign === slug;
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => setCampaign(slug)}
                      className={cn(
                        'flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors',
                        active
                          ? 'border-[#F97316] bg-[#F97316]/10'
                          : 'border-[#222228] bg-[#18181C] hover:border-[#2E2E36]',
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#FAFAFA]">{t.label}</span>
                        <span
                          className={cn(
                            'num rounded px-1.5 py-0.5 text-[10px] font-medium uppercase',
                            active ? 'bg-[#F97316] text-zinc-950' : 'bg-[#111114] text-[#71717A]',
                          )}
                        >
                          {t.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{t.summary}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="onboarding-gh">GitHub Username (optional)</Label>
                <span className="text-[11px] text-[#71717A]">Skip or add for auto-verified coding XP</span>
              </div>
              <div className="relative mt-1">
                <GitBranch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" aria-hidden />
                <Input
                  id="onboarding-gh"
                  value={githubUsername}
                  onChange={(e) => setGithubUsername(e.target.value)}
                  maxLength={39}
                  placeholder="octocat"
                  className="pl-9 font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#F87171]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end border-t border-[#222228] pt-4">
            <Button type="submit" variant="primary" disabled={!nameValid}>
              <span>Next: Set First Target</span>
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={launch} className="card space-y-6 p-6 sm:p-7">
          <div>
            <p className="label-caps text-[#F97316]">Step 2 · First Target (~15s)</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#FAFAFA]">
              What is the #1 thing you need to finish this week?
            </h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Phoenix turns this into your top Main Quest on today&apos;s board. Leave blank if you prefer auto-generated tasks.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <Label htmlFor="onboarding-goal">Weekly Target</Label>
              <Input
                id="onboarding-goal"
                value={firstGoal}
                onChange={(e) => setFirstGoal(e.target.value)}
                maxLength={160}
                placeholder={`e.g., ${meta.examples[0]}`}
                autoFocus
              />
            </div>

            <div>
              <p className="label-caps mb-2">Quick examples for {meta.label}</p>
              <div className="flex flex-wrap gap-2">
                {meta.examples.map((ex) => {
                  const chosen = firstGoal.trim() === ex;
                  return (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setFirstGoal(ex)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors',
                        chosen
                          ? 'border-[#F97316] bg-[#F97316]/15 text-[#FAFAFA]'
                          : 'border-[#222228] bg-[#18181C] text-[#A1A1AA] hover:border-[#2E2E36] hover:text-[#FAFAFA]',
                      )}
                    >
                      {chosen && <Check className="h-3 w-3 shrink-0 text-[#F97316]" aria-hidden />}
                      <span>{ex}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <Label>Daily Target</Label>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                {DAILY_PACES.map((pace) => {
                  const active = difficulty === pace.value;
                  return (
                    <button
                      key={pace.value}
                      type="button"
                      onClick={() => setDifficulty(pace.value)}
                      className={cn(
                        'rounded-lg border px-3 py-2.5 text-left transition-colors',
                        active
                          ? 'border-[#F97316] bg-[#F97316]/10'
                          : 'border-[#222228] bg-[#18181C] hover:border-[#2E2E36]',
                      )}
                    >
                      <p className="num text-xs font-semibold text-[#FAFAFA]">{pace.label}</p>
                      <p className="mt-0.5 text-[11px] text-[#71717A]">{pace.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#F87171]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#222228] pt-4">
            <Button type="button" variant="ghost" onClick={() => setStep(0)} disabled={busy}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              <span>Back</span>
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              <Rocket className="h-4 w-4" aria-hidden />
              <span>{busy ? 'Building Today\'s Board...' : 'Launch Today\'s Board'}</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

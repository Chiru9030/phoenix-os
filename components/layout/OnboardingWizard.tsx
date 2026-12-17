'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/primitives';
import { GameIcon } from '@/components/game/icons';
import { api } from '@/lib/client/api';
import { CLASSES } from '@/lib/game/classes';
import { STAT_LABELS, STAT_NAMES, type Difficulty, type StatName } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface CampaignOpt { slug: string; name: string; description: string | null; icon: string | null }
const DIFFS: { v: Difficulty; name: string; body: string }[] = [
  { v: 'gentle', name: 'Gentle', body: 'Lighter board (~4 quests/day). Ideal for busy schedules.' },
  { v: 'normal', name: 'Standard', body: 'Balanced board (~5-6 quests/day). Recommended default.' },
  { v: 'hardcore', name: 'Hardcore', body: 'High-volume board (up to 8 quests/day, +15% XP).' },
];

export function OnboardingWizard({ campaigns }: { campaigns: CampaignOpt[] }) {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [name, setName] = React.useState('');
  const [cls, setCls] = React.useState('Adventurer');
  const [campaign, setCampaign] = React.useState('general');
  const [focus, setFocus] = React.useState<StatName[]>([]);
  const [difficulty, setDifficulty] = React.useState<Difficulty>('normal');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const toggle = (s: StatName) => setFocus((f) => (f.includes(s) ? f.filter((x) => x !== s) : f.length < 3 ? [...f, s] : f));
  const nameOk = name.trim().length >= 2;

  async function start() {
    setBusy(true);
    setError('');
    try {
      await api('/api/onboarding', {
        body: {
          name: name.trim(),
          characterClass: cls,
          campaignSlug: campaign,
          focusStats: focus,
          difficulty,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      });
      router.push('/dashboard');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const steps = ['Profile', 'Track', 'Pace', 'Launch'];
  return (
    <div className="mx-auto w-full max-w-3xl">
      <ol className="mb-6 flex items-center gap-2" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                'num flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold',
                i < step
                  ? 'border-[#F97316] bg-[#F97316] text-zinc-950'
                  : i === step
                  ? 'border-[#F97316] text-[#F97316]'
                  : 'border-[#222228] text-[#71717A]',
              )}
              aria-current={i === step ? 'step' : undefined}
            >
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={cn('hidden text-xs font-medium sm:block', i === step ? 'text-[#FAFAFA]' : 'text-[#71717A]')}>
              {s}
            </span>
            {i < steps.length - 1 && <span className="h-px flex-1 bg-[#222228]" />}
          </li>
        ))}
      </ol>

      <div className="rounded-xl border border-[#222228] bg-[#111114] p-6 md:p-8">
        {step === 0 && (
          <div>
            <h1 className="text-2xl font-semibold text-[#FAFAFA]">Set up your profile</h1>
            <div className="mt-5 max-w-sm">
              <Label htmlFor="name">Display name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="e.g. Alex" autoFocus />
            </div>
            <p className="label-caps mt-6">Starting specialization</p>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Class">
              {CLASSES.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  role="radio"
                  aria-checked={cls === c.name}
                  onClick={() => setCls(c.name)}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border p-3 text-left transition-colors',
                    cls === c.name ? 'border-[#F97316] bg-[#F97316]/10' : 'border-[#222228] bg-[#18181C] hover:border-[#2E2E36]',
                  )}
                >
                  <div>
                    <p className="text-sm font-semibold text-[#FAFAFA]">{c.name}</p>
                    <p className="text-xs text-[#A1A1AA]">{c.blurb}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <h1 className="text-2xl font-semibold text-[#FAFAFA]">Pick your primary track</h1>
            <p className="mt-1 text-sm text-[#A1A1AA]">Tailors suggested quests. You can switch any time in Plan without losing progress.</p>
            <div className="mt-5 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Campaign">
              {campaigns.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  role="radio"
                  aria-checked={campaign === c.slug}
                  onClick={() => setCampaign(c.slug)}
                  className={cn(
                    'flex gap-3 rounded-lg border p-4 text-left transition-colors',
                    campaign === c.slug ? 'border-[#F97316] bg-[#F97316]/10' : 'border-[#222228] bg-[#18181C] hover:border-[#2E2E36]',
                  )}
                >
                  <GameIcon name={c.icon} className="mt-0.5 h-5 w-5 shrink-0 text-[#F97316]" />
                  <div>
                    <p className="text-sm font-semibold text-[#FAFAFA]">{c.name}</p>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">{c.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className="text-2xl font-semibold text-[#FAFAFA]">Configure daily pacing</h1>
            <p className="label-caps mt-5">
              Focus attributes <span className="normal-case tracking-normal text-[#71717A]">(up to 3)</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {STAT_NAMES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={focus.includes(s)}
                  onClick={() => toggle(s)}
                  className={cn(
                    'rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors',
                    focus.includes(s)
                      ? 'border-[#F97316] bg-[#F97316]/15 text-[#F97316]'
                      : 'border-[#222228] bg-[#18181C] text-[#A1A1AA] hover:border-[#2E2E36]',
                  )}
                >
                  {STAT_LABELS[s]}
                </button>
              ))}
            </div>
            <p className="label-caps mt-6">Daily load</p>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Difficulty">
              {DIFFS.map((d) => (
                <button
                  key={d.v}
                  type="button"
                  role="radio"
                  aria-checked={difficulty === d.v}
                  onClick={() => setDifficulty(d.v)}
                  className={cn(
                    'rounded-lg border p-3.5 text-left transition-colors',
                    difficulty === d.v ? 'border-[#F97316] bg-[#F97316]/10' : 'border-[#222228] bg-[#18181C] hover:border-[#2E2E36]',
                  )}
                >
                  <p className="text-sm font-semibold text-[#FAFAFA]">{d.name}</p>
                  <p className="mt-1 text-xs text-[#A1A1AA]">{d.body}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="text-center py-4">
            <p className="label-caps text-[#F97316]">Ready</p>
            <h1 className="mt-2 text-2xl font-semibold text-[#FAFAFA]">
              {name.trim()} · {cls}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#A1A1AA]">
              {campaigns.find((c) => c.slug === campaign)?.name} · {DIFFS.find((d) => d.v === difficulty)?.name}
              {focus.length ? ` · Focus: ${focus.map((s) => STAT_LABELS[s]).join(', ')}` : ''}
            </p>
            <p className="mx-auto mt-4 max-w-md text-xs text-[#71717A]">
              Your daily execution board is ready. Add your real goals and habits anytime in Plan.
            </p>
            {error && (
              <p role="alert" className="mx-auto mt-4 max-w-md rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#F87171]">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="mt-8 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || busy}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          {step < 3 ? (
            <Button variant="primary" onClick={() => setStep((s) => s + 1)} disabled={step === 0 && !nameOk}>
              Next
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="primary" size="lg" onClick={start} loading={busy}>
              Open Dashboard
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

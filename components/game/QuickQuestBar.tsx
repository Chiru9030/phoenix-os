'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Sparkles, ChevronDown, ChevronUp, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/primitives';
import { api } from '@/lib/client/api';
import { useGame } from './GameProvider';
import type { QuestType } from '@/lib/types';
import { cn } from '@/lib/utils';

const PRESETS = [
  { label: 'Coding Sprint', prompt: 'Software development, leetcode algorithms and coding practice' },
  { label: 'Exam & Study', prompt: 'Intensive study session, notes revision and active recall' },
  { label: 'Gym & Fitness', prompt: 'Strength workout, cardio, mobility stretching and hydration' },
  { label: 'Deep Work', prompt: 'High-leverage focused deep work on core project milestone' },
];

export function QuickQuestBar({ className }: { className?: string }) {
  const router = useRouter();
  const game = useGame();
  const [title, setTitle] = React.useState('');
  const [type, setType] = React.useState<QuestType>('side');
  const [busy, setBusy] = React.useState(false);
  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiPrompt, setAiPrompt] = React.useState('');
  const [aiBusy, setAiBusy] = React.useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      await api('/api/quests', { body: { title: clean, type } });
      setTitle('');
      game.play('complete');
      game.haptic('medium');
      game.toast({ tone: 'sage', title: `Quest added: "${clean}"` });
      router.refresh();
    } catch (err) {
      game.play('error');
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleAiGenerate(promptText: string) {
    const text = promptText.trim();
    if (!text || aiBusy) return;
    setAiBusy(true);
    try {
      const res = await api<{ ok: boolean; message?: string }>('/api/quests/ai-generate', {
        body: { prompt: text },
      });
      game.play('complete');
      game.haptic('medium');
      game.toast({ tone: 'sage', title: 'Quests generated', body: res.message });
      setAiPrompt('');
      setAiOpen(false);
      router.refresh();
    } catch (err) {
      game.play('error');
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className={cn('space-y-3 rounded-xl border border-[#222228] bg-[#111114] p-3.5', className)}>
      <form onSubmit={handleAdd} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a quest for today..."
            className="pr-24"
            maxLength={160}
            disabled={busy}
          />
          <button
            type="button"
            onClick={() => setType((t) => (t === 'main' ? 'side' : t === 'side' ? 'daily_challenge' : 'main'))}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#F97316] hover:bg-[#1E1E24]"
          >
            {type === 'main' ? 'Main' : type === 'daily_challenge' ? 'Habit' : 'Side'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!title.trim()}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setAiOpen(!aiOpen)} className="gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#F97316]" />
            <span>Suggest</span>
            {aiOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </Button>
        </div>
      </form>

      {aiOpen && (
        <div className="rounded-lg border border-[#222228] bg-[#18181C] p-3">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiGenerate(p.prompt)}
                className="rounded-md border border-[#222228] bg-[#111114] px-2.5 py-1 text-xs text-[#A1A1AA] transition-colors hover:border-[#F97316] hover:text-[#FAFAFA]"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <Input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Or enter a custom focus area..."
              className="h-8 text-xs"
              disabled={aiBusy}
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={aiBusy}
              disabled={!aiPrompt.trim()}
              onClick={() => handleAiGenerate(aiPrompt)}
            >
              <Target className="h-3.5 w-3.5" />
              Generate
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

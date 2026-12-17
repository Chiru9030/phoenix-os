'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GitBranch, Loader2, RefreshCw } from 'lucide-react';
import { api } from '@/lib/client/api';
import type { CompletionResult } from '@/lib/server/quests';
import { useGame } from './GameProvider';

interface SyncState {
  verified: boolean;
  count: number;
  label: string;
}

export function GithubSyncButton({
  githubUsername,
  hasCodeOrBuildQuest,
  today,
}: {
  githubUsername: string;
  hasCodeOrBuildQuest: boolean;
  today: string;
}) {
  const router = useRouter();
  const game = useGame();
  const [busy, setBusy] = React.useState(false);
  const [sync, setSync] = React.useState<SyncState | null>(null);

  const storageKey = `phoenix.github_sync:${today}:${githubUsername}`;

  React.useEffect(() => {
    if (!githubUsername) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setSync(JSON.parse(raw) as SyncState);
    } catch {
      // Ignore invalid cached state
    }
  }, [githubUsername, storageKey]);

  async function handleSync() {
    if (!githubUsername || busy) return;
    setBusy(true);
    try {
      const res = await api<{
        verified: boolean;
        count: number;
        xpAwarded?: number;
        completion?: CompletionResult | null;
        message: string;
      }>('/api/verify/github', {
        body: { username: githubUsername },
      });

      const next: SyncState = {
        verified: res.verified,
        count: res.count,
        label: res.verified
          ? `${res.count} commit${res.count > 1 ? 's' : ''} synced today`
          : 'No public commits yet today',
      };
      setSync(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }

      if (res.completion) {
        game.celebrate(res.completion);
        router.refresh();
      } else {
        game.toast({
          tone: res.verified ? 'sage' : 'arcane',
          title: next.label,
          body: res.verified ? res.message : undefined,
        });
      }
    } catch (err) {
      game.play('error');
      game.toast({ tone: 'ember', title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!githubUsername) {
    if (!hasCodeOrBuildQuest) return null;
    return (
      <Link
        href="/settings"
        className="text-[11px] font-medium text-[#A1A1AA] underline decoration-[#2E2E36] underline-offset-4 transition-colors hover:text-[#F97316]"
      >
        Connect GitHub in Settings for auto-verified coding XP
      </Link>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleSync}
        disabled={busy}
        className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#222228] bg-[#18181C] px-2.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-[#2E2E36] disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-3 w-3 animate-spin text-[#F97316]" /> : <GitBranch className="h-3 w-3 text-[#F97316]" />}
        <span>Sync GitHub</span>
        {!busy && <RefreshCw className="h-2.5 w-2.5 text-[#71717A]" aria-hidden />}
      </button>

      {sync && (
        <span
          className={`num rounded-md border px-2 py-0.5 text-[11px] font-medium ${
            sync.verified
              ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
              : 'border-[#222228] bg-[#18181C] text-[#A1A1AA]'
          }`}
        >
          {sync.label}
        </span>
      )}
    </div>
  );
}

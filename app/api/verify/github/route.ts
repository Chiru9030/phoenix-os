import { z } from 'zod';
import { api, body } from '@/lib/server/api';
import { logEvent } from '@/lib/server/logger';
import { safeTimezone, todayInTz } from '@/lib/game/dates';
import { inferTags } from '@/lib/game/rewards';
import { completeQuest } from '@/lib/server/quests';
import { must } from '@/lib/server/util';
import type { QuestRow } from '@/lib/server/rows';

const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

const VerifyGithubSchema = z.object({
  username: z.string().trim().min(1).max(39).regex(GITHUB_USERNAME_RE, 'Invalid GitHub username format.').optional(),
});

interface GitHubPublicEvent {
  type?: string;
  created_at?: string;
  repo?: { name?: string };
  payload?: { commits?: unknown[]; size?: number };
}

function isCodingQuest(q: Pick<QuestRow, 'title' | 'tags'>): boolean {
  if (q.tags.includes('coding_practice') || q.tags.includes('internship')) return true;
  const inferred = inferTags(q.title);
  return inferred.includes('coding_practice') || inferred.includes('internship');
}

export const POST = api(async ({ req, db, p }) => {
  const input = await body(req, VerifyGithubSchema);
  const savedHandle = typeof p.profile.notification_prefs?.github_username === 'string'
    ? p.profile.notification_prefs.github_username.trim()
    : '';
  const username = input.username || savedHandle;
  if (!username || !GITHUB_USERNAME_RE.test(username)) {
    return { verified: false, count: 0, xpAwarded: 0, message: 'No valid GitHub username configured.' };
  }

  const today = todayInTz(p.profile.timezone);
  const tz = safeTimezone(p.profile.timezone);

  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public`, {
      headers: {
        'User-Agent': 'Phoenix-OS-Verification',
        Accept: 'application/vnd.github.v3+json',
      },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 60 },
    });

    if (!res.ok) {
      return {
        verified: false,
        count: 0,
        xpAwarded: 0,
        message: `Could not verify GitHub user "${username}". Check username spelling.`,
      };
    }

    const raw = (await res.json()) as unknown;
    const events = Array.isArray(raw) ? (raw as GitHubPublicEvent[]) : [];
    const todayEvents = events.filter((e) => {
      if (e.type !== 'PushEvent' || typeof e.created_at !== 'string') return false;
      const eventDate = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(e.created_at));
      return eventDate === today;
    });

    let commitCount = 0;
    let recentRepo = '';

    for (const ev of todayEvents) {
      const commits = Array.isArray(ev.payload?.commits) ? ev.payload.commits.length : Number(ev.payload?.size ?? 0);
      commitCount += Math.max(0, commits);
      if (!recentRepo && typeof ev.repo?.name === 'string') recentRepo = ev.repo.name;
    }

    if (commitCount === 0) {
      return {
        verified: false,
        count: 0,
        xpAwarded: 0,
        message: 'No public commits yet today',
      };
    }

    const pending = await must<QuestRow[]>(
      db.from('quests')
        .select('*')
        .eq('character_id', p.character.id)
        .eq('quest_date', today)
        .eq('status', 'pending')
        .order('created_at'),
    );
    const codingQuest = pending.find(isCodingQuest);

    if (codingQuest) {
      const completion = await completeQuest(db, p, codingQuest.id);
      return {
        verified: true,
        count: commitCount,
        recentRepo,
        completedQuestTitle: completion.quest.title,
        xpAwarded: completion.xp,
        completion,
        message: `${commitCount} commit${commitCount > 1 ? 's' : ''} synced today (${recentRepo}) · Auto-completed "${completion.quest.title}" (+${completion.xp} XP)`,
      };
    }

    return {
      verified: true,
      count: commitCount,
      recentRepo,
      completedQuestTitle: null,
      xpAwarded: 0,
      completion: null,
      message: `${commitCount} commit${commitCount > 1 ? 's' : ''} synced today`,
    };
  } catch (err) {
    logEvent('warn', 'github_verify_failed', { username, error: err instanceof Error ? err.message : String(err) });
    return {
      verified: false,
      count: 0,
      xpAwarded: 0,
      message: 'GitHub verification timed out or failed upstream. Please retry.',
    };
  }
});

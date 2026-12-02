import { z } from 'zod';
import { api, body } from '@/lib/server/api';
import { logEvent } from '@/lib/server/logger';
import { safeTimezone, todayInTz } from '@/lib/game/dates';

const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

const VerifyGithubSchema = z.object({
  username: z.string().trim().min(1).max(39).regex(GITHUB_USERNAME_RE, 'Invalid GitHub username format.'),
});

interface GitHubPublicEvent {
  type?: string;
  created_at?: string;
  repo?: { name?: string };
  payload?: { commits?: unknown[] };
}

export const POST = api(async ({ req, p }) => {
  const { username } = await body(req, VerifyGithubSchema);
  const today = todayInTz(p.profile.timezone);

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
      return { verified: false, count: 0, message: `Could not verify GitHub user "${username}". Check username spelling.` };
    }

    const raw = (await res.json()) as unknown;
    const events = Array.isArray(raw) ? (raw as GitHubPublicEvent[]) : [];
    const todayEvents = events.filter((e) => {
      if (e.type !== 'PushEvent' || typeof e.created_at !== 'string') return false;
      const eventDate = new Intl.DateTimeFormat('en-CA', { timeZone: safeTimezone(p.profile.timezone) }).format(new Date(e.created_at));
      return eventDate === today;
    });

    let commitCount = 0;
    let recentRepo = '';

    for (const ev of todayEvents) {
      const commits = Array.isArray(ev.payload?.commits) ? ev.payload.commits : [];
      commitCount += commits.length;
      if (!recentRepo && typeof ev.repo?.name === 'string') recentRepo = ev.repo.name;
    }

    if (commitCount > 0) {
      return {
        verified: true,
        count: commitCount,
        recentRepo,
        message: `Verified! Found ${commitCount} GitHub commit${commitCount > 1 ? 's' : ''} pushed today to ${recentRepo}.`,
      };
    }

    return {
      verified: false,
      count: 0,
      message: `No public commits found for ${username} today (${today}). Push a commit and verify again!`,
    };
  } catch (err) {
    logEvent('warn', 'github_verify_failed', { username, error: err instanceof Error ? err.message : String(err) });
    return { verified: false, count: 0, message: 'GitHub verification timed out or failed upstream. Please retry.' };
  }
});

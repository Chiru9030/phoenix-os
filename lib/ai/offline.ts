import type { BossContext, BossDraft, BriefingContext, CoachContext, CoachTurn, DMResult, Difficulty, DungeonMaster, GoalInput, QuestContext, QuestDraft, QuestType, StatName, WeeklyReportContent, WeeklyReportContext } from '@/lib/types';
import { STAT_LABELS } from '@/lib/types';
import { daysBetween } from '@/lib/game/dates';
import { computePillars } from '@/lib/game/pillars';
import { TAGS, inferTags, normalizeTags } from '@/lib/game/rewards';
import { CLOSERS, DAILY, MAIN, OPENERS, SECRET, SIDE, voiceFor, type Template } from './content';
import { pick, seeded, shuffle } from './rng';
import { CRISIS_REPLY, cleanText, looksLikeCrisis } from './sanitize';

const ok = <T>(value: T): DMResult<T> => ({ value, source: 'offline', provider: 'offline' });
const LIMIT = { gentle: 4, normal: 6, hardcore: 8 } as const;
const MIN_SIDE = { gentle: 1, normal: 2, hardcore: 3 } as const;
/** Board size a template-only board grows to (real tasks may push it up to LIMIT). */
const TARGET = { gentle: 4, normal: 5, hardcore: 7 } as const;
const PRIORITY: Record<QuestType, number> = { boss_fight: 0, main: 1, daily_challenge: 2, side: 3 };
const r1 = (n: number) => Math.round(n * 10) / 10;

export const STAT_ADVICE: Record<StatName, string> = {
  strength: 'Add one short strength session early next week. Consistency drives strength.',
  intelligence: 'Block two 90-minute deep-work sessions early in the week while focus is highest.',
  wisdom: 'Schedule 15 minutes of reading or mindfulness daily; steady reflection compounds.',
  discipline: 'Fix your sleep cutoff before 11 PM and wake time to stabilize execution.',
  charisma: 'Initiate two deliberate conversations next week to strengthen rapport.',
  health: 'Sleep before 11 PM, maintain hydration, and add two brisk walks for recovery.',
  creativity: 'Reserve one 20-minute build session strictly for making something new.',
  coding_skill: 'Complete one focused coding problem daily rather than cramming on weekends.',
  communication: 'Practice explaining one technical idea concisely out loud each day.',
  finance: 'Spend 15 minutes on Sunday auditing expenses and updating one savings metric.',
};

function templateScore(t: Template, focus: StatName[], low: StatName[], rng: () => number): number {
  let s = rng();
  for (const tag of t.tags) for (const stat of Object.keys(TAGS[tag]?.stats ?? {}) as StatName[]) { if (focus.includes(stat)) s += 2; else if (low.includes(stat)) s += 1; }
  return s;
}
const urgencyText = (iso: string, due: string | null) => {
  if (!due) return '';
  const n = daysBetween(iso, due);
  return n < 0 ? `Overdue by ${-n} day${-n > 1 ? 's' : ''}.` : n === 0 ? 'Due today.' : n === 1 ? 'Due tomorrow.' : `Due in ${n} days.`;
};

export class OfflineDungeonMaster implements DungeonMaster {
  readonly name = 'offline';

  /** Synchronous core, also used by the LLM engine as the guaranteed-coverage baseline. */
  buildQuests(ctx: QuestContext): QuestDraft[] {
    const rng = seeded(ctx.characterName, ctx.isoDate, ctx.campaignSlug);
    const voice = voiceFor(ctx.campaignSlug);
    const limit = LIMIT[ctx.difficulty];
    const recent = new Set(ctx.recentTitles.map((t) => t.toLowerCase()));
    const byDue = (a: GoalInput, b: GoalInput) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
    const tagsFor = (title: string, tags: string[]) => { const n = normalizeTags(tags); return n.length ? n : inferTags(title); };
    const real: QuestDraft[] = [];

    const goalDraft = (g: GoalInput, type: QuestType): QuestDraft => {
      const urg = urgencyText(ctx.isoDate, g.dueDate);
      const desc = type === 'boss_fight'
        ? `${pick(rng, voice.qualifiers)} ${pick(rng, voice.targets)} target. ${pick(rng, voice.notes)} ${urg}`.trim()
        : `${pick(rng, OPENERS[type])} ${urg} ${pick(rng, CLOSERS)}`.replace(/\s+/g, ' ').trim();
      return { type, title: cleanText(g.title, 120), description: desc, tags: tagsFor(g.title, g.tags), goalId: g.id };
    };
    ctx.goals.filter((g) => g.questType === 'boss_fight').sort(byDue).slice(0, 1).forEach((g) => real.push(goalDraft(g, 'boss_fight')));
    ctx.goals.filter((g) => g.questType === 'main').sort(byDue).slice(0, 2).forEach((g) => real.push(goalDraft(g, 'main')));
    ctx.goals.filter((g) => g.questType === 'side').sort(byDue).slice(0, 2).forEach((g) => real.push(goalDraft(g, 'side')));
    for (const h of ctx.habits) {
      const type: QuestType = h.questType;
      real.push({ type, title: cleanText(h.title, 120), description: `${pick(rng, OPENERS[type])} ${pick(rng, CLOSERS)}`, tags: tagsFor(h.title, h.tags), habitId: h.id });
    }

    // Real tasks always win. Cap them at the daily limit, boss → main → daily → side.
    let drafts = real.sort((a, b) => PRIORITY[a.type] - PRIORITY[b.type]).slice(0, limit);

    // Fill gaps from the track's template library, steering toward focus + weakest stats.
    const sortedStats = (Object.entries(ctx.stats) as [StatName, number][]).sort((a, b) => a[1] - b[1]).map(([s]) => s);
    const low = sortedStats.slice(0, 3);
    const used = new Set(drafts.map((d) => d.title.toLowerCase()));
    const pool = (map: Record<string, Template[]>) => {
      const list = [...(map[ctx.campaignSlug] ?? []), ...(ctx.campaignSlug === 'general' ? [] : map.general)];
      return shuffle(rng, list).sort((a, b) => templateScore(b, ctx.focusStats, low, rng) - templateScore(a, ctx.focusStats, low, rng));
    };
    const take = (type: QuestType, templates: Template[]): boolean => {
      const t = templates.find((x) => !used.has(x.title.toLowerCase()) && !recent.has(x.title.toLowerCase()))
        ?? templates.find((x) => !used.has(x.title.toLowerCase()));
      if (!t) return false;
      used.add(t.title.toLowerCase());
      drafts.push({ type, title: t.title, description: t.description, tags: t.tags });
      return true;
    };
    const count = (type: QuestType) => drafts.filter((d) => d.type === type).length;
    if (count('main') + count('boss_fight') === 0 && drafts.length < limit) take('main', pool(MAIN));
    if (count('daily_challenge') === 0 && drafts.length < limit) take('daily_challenge', shuffle(rng, DAILY));
    while ((count('side') < MIN_SIDE[ctx.difficulty] || drafts.length < TARGET[ctx.difficulty]) && drafts.length < limit) if (!take('side', pool(SIDE))) break;
    if (ctx.isWeekend && drafts.length < limit && rng() < 0.5) take('side', shuffle(rng, SIDE.general));
    drafts = drafts.sort((a, b) => PRIORITY[a.type] - PRIORITY[b.type]).slice(0, limit);
    return drafts;
  }

  async generateDailyQuests(ctx: QuestContext) { return ok(this.buildQuests(ctx)); }

  /** Bonus task event template (deterministic per user-day). */
  secretQuest(ctx: QuestContext): QuestDraft {
    const t = pick(seeded(ctx.characterName, ctx.isoDate, 'secret'), SECRET);
    return { type: 'side', title: t.title, description: t.description, tags: t.tags };
  }

  async generateBriefing(ctx: BriefingContext) {
    const main = ctx.drafts.find((d) => d.type === 'boss_fight') ?? ctx.drafts.find((d) => d.type === 'main') ?? ctx.drafts[0];
    const { pillars } = computePillars(ctx.stats);
    const weakestPillar = [...pillars].sort((a, b) => a.score - b.score)[0];

    const y = ctx.yesterdayStats;
    const momentum = y && y.total > 0
      ? `${y.completed}/${y.total} done yesterday`
      : `${ctx.goals.length} active goal${ctx.goals.length === 1 ? '' : 's'}`;
    const streakLabel = ctx.currentStreak > 0 ? `Day ${ctx.currentStreak} streak` : 'Fresh start today';
    const s1 = `${streakLabel} (${momentum}) — lowest pillar: ${weakestPillar.label}.`;
    const s2 = main
      ? `Primary target: "${main.title}".`
      : 'Clear your first focused block to build momentum.';
    return ok(`${s1} ${s2}`);
  }

  async generateBoss(ctx: BossContext): Promise<DMResult<BossDraft>> {
    const rng = seeded(ctx.seed, ctx.campaignSlug);
    const v = voiceFor(ctx.campaignSlug);
    const scope = ctx.difficulty === 'legendary'
      ? 'High-difficulty milestone requiring sustained output.'
      : ctx.difficulty === 'very_hard'
      ? 'Elevated workload milestone.'
      : ctx.difficulty === 'hard'
      ? 'Focused weekly objective.'
      : 'Baseline weekly target.';
    return ok({
      name: `The ${pick(rng, v.qualifiers)} ${pick(rng, v.targets)}`,
      description: `${scope} Active for seven days near ${v.trackLabel}. Every quest completed reduces remaining HP.`,
    });
  }

  async generateWeeklyReport(ctx: WeeklyReportContext): Promise<DMResult<WeeklyReportContent>> {
    const m = ctx.metrics;
    const rate = Math.round(m.completionRate * 100);
    const lead = rate >= 80 ? 'Strong execution week.' : rate >= 50 ? 'Solid baseline with room to tighten.' : 'Low-output week; treat it as baseline telemetry.';
    const top = (Object.entries(m.statDeltas) as [StatName, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const statLine = top.length ? top.map(([s, v]) => `${STAT_LABELS[s]} +${r1(v)}`).join(', ') : 'No stat deltas recorded';
    const totalXp = m.xpByDay.reduce((a, b) => a + b, 0);
    const summary = `${lead} ${ctx.characterName} completed ${m.questsCompleted} of ${m.questsTotal} quests (${rate}%) across ${m.activeDays} active day${m.activeDays === 1 ? '' : 's'} for ${totalXp} XP. ${statLine}.${m.bossesDefeated ? ` Weekly targets cleared: ${m.bossesDefeated}.` : ''}`;
    let weakness: string, recommendation: string;
    if (m.questsTotal > 0 && rate < 50) { weakness = `Consistency: ${rate}% quest completion.`; recommendation = 'Reduce daily board size next week: lock in 3 non-negotiable tasks per morning.'; }
    else if (m.activeDays < 5) { weakness = `Rhythm: ${m.activeDays} active day${m.activeDays === 1 ? '' : 's'}.`; recommendation = 'Complete at least one 15-minute focus block daily to protect consistency.'; }
    else if (m.weakestStat) { weakness = `${STAT_LABELS[m.weakestStat]}: lowest gain this week.`; recommendation = STAT_ADVICE[m.weakestStat]; }
    else { weakness = 'Balanced baseline; increase task variety.'; recommendation = 'Add one quest targeting an undertrained pillar next week.'; }
    return ok({ summary, weakness, recommendation });
  }

  async coach(ctx: CoachContext, _history: CoachTurn[], message: string): Promise<DMResult<string>> {
    if (looksLikeCrisis(message)) return ok(CRISIS_REPLY);
    const m = message.toLowerCase();
    const next = ctx.pendingQuestTitles[0];
    let reply: string;
    if (/(motivat|tired|lazy|can'?t|burn(ed)? ?out|give up|overwhelm|stress|stuck|exhaust)/.test(m)) {
      reply = `Lower the activation barrier instead of skipping: ${next ? `run ten minutes of focused work on "${next}"` : 'pick the shortest pending task'}. Starting breaks resistance${ctx.currentStreak > 1 ? `, and your ${ctx.currentStreak}-day streak shows you can sustain it` : ''}.`;
    } else if (/(plan|schedule|today|what should|where (do|should) i start|prioriti|next)/.test(m)) {
      reply = ctx.pendingQuestTitles.length ? `Recommended order today: ${ctx.pendingQuestTitles.slice(0, 3).map((t, i) => `${i + 1}) ${t}`).join('  ')}. Start with #1 for highest leverage.` : 'Today is clear. Rest or add your next priority in Plan.';
    } else if (/streak/.test(m)) {
      reply = ctx.currentStreak > 0 ? `Current streak: ${ctx.currentStreak} days. Complete one quest today to extend it.` : 'Current streak is 0. Finish any single quest today to restart it.';
    } else if (/boss/.test(m)) {
      reply = ctx.activeBossName ? `${ctx.activeBossName} loses HP on every completed quest, with Boss Fight tasks dealing double damage.` : 'No active weekly target right now; a new one initializes on rollover.';
    } else if (/(stat|weak|improve|level|grow|better)/.test(m) && ctx.weakestStat) {
      reply = `Lowest attribute: ${STAT_LABELS[ctx.weakestStat]}. ${STAT_ADVICE[ctx.weakestStat]}`;
    } else {
      reply = `Level ${ctx.level} · ${ctx.campaignName}${ctx.currentStreak ? ` · ${ctx.currentStreak}-day streak` : ''}. ${ctx.completedToday ? `${ctx.completedToday} completed today. ` : ''}${next ? `Next highest priority: "${next}".` : 'All pending items clear.'}`;
    }
    return ok(reply);
  }

  async generateCustomQuests(prompt: string, _ctx?: { characterName: string; level: number; stats: Record<StatName, number>; difficulty: Difficulty; campaignName: string }): Promise<DMResult<Array<{ title: string; description: string; type: QuestType; tags: string[] }>>> {
    const p = prompt.toLowerCase();
    const cleaned = cleanText(prompt, 50);
    if (/(code|dev|program|react|next|node|python|java|api|sql|database|bug|git|fullstack|frontend|backend|dsa|leetcode|algo)/i.test(p)) {
      return ok([
        { type: 'main', title: `Ship core implementation: ${cleaned}`, description: 'Build, test, and verify the core module without context switching.', tags: ['coding_practice', 'deep_work'] },
        { type: 'side', title: 'Solve 1 timed algorithmic problem', description: 'Complete one problem and note edge-case trade-offs.', tags: ['coding_practice', 'study'] },
        { type: 'daily_challenge', title: '45-minute distraction-free coding sprint', description: 'Close non-essential tabs and work a single ticket end-to-end.', tags: ['deep_work', 'meditation'] },
      ]);
    }
    if (/(study|exam|calculus|revision|test|quiz|semester|math|physics|college|notes|read|learn)/i.test(p)) {
      return ok([
        { type: 'main', title: `Deep study block: ${cleaned}`, description: 'Work through core concepts and write concise summary notes.', tags: ['study', 'deep_work'] },
        { type: 'side', title: 'Active recall: 25-minute self-test', description: 'Quiz yourself without looking at notes to identify gaps.', tags: ['study', 'reading'] },
        { type: 'daily_challenge', title: 'Two uninterrupted 25-minute focus blocks', description: 'Stay on a single syllabus unit until the timer clears.', tags: ['deep_work', 'study'] },
      ]);
    }
    if (/(gym|workout|fitness|run|cardio|lift|weights|pushup|health|diet|walk|steps)/i.test(p)) {
      return ok([
        { type: 'main', title: `Training session: ${cleaned}`, description: 'Complete every scheduled working set with controlled form.', tags: ['gym', 'cardio'] },
        { type: 'side', title: 'Hydration & mobility: 2L water + 10m stretch', description: 'Support joint mobility and baseline recovery.', tags: ['hydration', 'sleep'] },
        { type: 'daily_challenge', title: 'Post-session recovery & walk', description: 'Finish 10 minutes of low-impact cooldown walking.', tags: ['gym', 'cardio'] },
      ]);
    }
    return ok([
      { type: 'main', title: `Execute primary priority: ${cleanText(prompt, 60)}`, description: 'Finish the core deliverable before checking messages.', tags: ['deep_work', 'admin'] },
      { type: 'side', title: 'Workspace reset: clear tools & prioritize', description: 'Remove physical and digital clutter in 10 minutes.', tags: ['admin', 'writing'] },
      { type: 'daily_challenge', title: '30-minute single-task focus block', description: 'Commit to one clearly scoped deliverable.', tags: ['deep_work', 'meditation'] },
    ]);
  }
}

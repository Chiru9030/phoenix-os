'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, Check, Compass, Repeat, Target, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, Empty, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/client/api';
import { cn } from '@/lib/utils';
import { useGame } from './GameProvider';
import { BossCard, type BossLite } from './BossCard';

export interface GoalLite {
  id: string;
  title: string;
  notes: string | null;
  quest_type: 'main' | 'side' | 'boss_fight';
  due_date: string | null;
  status: 'active' | 'done' | 'dropped';
}
export interface HabitLite {
  id: string;
  title: string;
  quest_type: 'main' | 'side' | 'daily_challenge';
  days_of_week: number[];
  active: boolean;
}
export interface CampaignChoice {
  slug: string;
  name: string;
  description: string | null;
}

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const GOAL_TYPES = { main: 'Main Quest', side: 'Side Quest', boss_fight: 'Boss Fight' } as const;
const HABIT_TYPES = { side: 'Side Quest', daily_challenge: 'Daily Habit', main: 'Main Quest' } as const;

export function TaskManager({
  goals,
  habits,
  today,
  campaigns = [],
  activeCampaignSlug = 'general',
  boss = null,
}: {
  goals: GoalLite[];
  habits: HabitLite[];
  today: string;
  campaigns?: CampaignChoice[];
  activeCampaignSlug?: string;
  boss?: BossLite | null;
}) {
  const router = useRouter();
  const game = useGame();
  const [busy, setBusy] = React.useState(false);
  const [campSlug, setCampSlug] = React.useState(activeCampaignSlug);
  const [g, setG] = React.useState({ title: '', notes: '', questType: 'main' as GoalLite['quest_type'], dueDate: '' });
  const [h, setH] = React.useState({ title: '', questType: 'daily_challenge' as HabitLite['quest_type'], days: [0, 1, 2, 3, 4, 5, 6] });

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try {
      await fn();
      if (ok) game.toast({ tone: 'sage', title: ok });
      router.refresh();
    } catch (e) {
      game.play('error');
      game.toast({ tone: 'ember', title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const addGoal = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api<{ onBoard: boolean }>('/api/goals', {
        body: { title: g.title, notes: g.notes || undefined, questType: g.questType, dueDate: g.dueDate || null },
      });
      setG({ title: '', notes: '', questType: 'main', dueDate: '' });
      game.toast({
        tone: 'sage',
        title: r.onBoard ? 'Added to today' : 'Goal added',
        body: r.onBoard ? 'Visible on Today now.' : 'Scheduled for upcoming boards.',
      });
    });
  };

  const addHabit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api<{ onBoard: boolean }>('/api/habits', {
        body: { title: h.title, questType: h.questType, daysOfWeek: h.days },
      });
      setH({ title: '', questType: 'daily_challenge', days: [0, 1, 2, 3, 4, 5, 6] });
      game.toast({
        tone: 'sage',
        title: r.onBoard ? 'Habit added to today' : 'Habit created',
        body: r.onBoard ? 'Added to Today.' : 'Active on selected days.',
      });
    });
  };

  const changeCampaign = (slug: string) => {
    setCampSlug(slug);
    void run(async () => {
      await api('/api/campaign', { body: { slug } });
    }, 'Campaign focus updated');
  };

  const active = goals.filter((x) => x.status === 'active');
  const done = goals.filter((x) => x.status === 'done').slice(0, 8);
  const overdue = (d: string | null) => !!d && d < today;

  return (
    <div className="space-y-6">
      {(campaigns.length > 0 || boss) && (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          {campaigns.length > 0 && (
            <div className="rounded-xl border border-[#222228] bg-[#111114] p-4">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#F97316]" aria-hidden />
                <h2 className="text-sm font-semibold text-[#FAFAFA]">Active Campaign Track</h2>
              </div>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Shapes auto-generated quests and weekly targets. Switching preserves all progress.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Select
                  aria-label="Active campaign"
                  value={campSlug}
                  disabled={busy}
                  onChange={(e) => changeCampaign(e.target.value)}
                  className="sm:max-w-xs"
                >
                  {campaigns.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <span className="text-xs text-[#71717A]">
                  {campaigns.find((c) => c.slug === campSlug)?.description}
                </span>
              </div>
            </div>
          )}
          {boss && <BossCard boss={boss} compact />}
        </div>
      )}

      <Tabs defaultValue="goals">
        <TabsList aria-label="Task types">
          <TabsTrigger value="goals">
            <Target className="mr-1.5 inline h-3.5 w-3.5" aria-hidden />
            Goals ({active.length})
          </TabsTrigger>
          <TabsTrigger value="habits">
            <Repeat className="mr-1.5 inline h-3.5 w-3.5" aria-hidden />
            Habits ({habits.filter((x) => x.active).length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="goals" className="grid gap-5 lg:grid-cols-[1fr_22rem]">
          <div className="order-2 space-y-2.5 lg:order-1">
            {active.length === 0 ? (
              <Empty icon={<Target className="h-7 w-7" />} title="No active goals">
                Add a milestone, assignment, or deadline. Active goals automatically appear on Today.
              </Empty>
            ) : (
              active.map((x) => (
                <div key={x.id} className="flex items-start gap-3 rounded-xl border border-[#222228] bg-[#111114] p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={x.quest_type === 'boss_fight' ? 'ember' : x.quest_type === 'main' ? 'accent' : 'muted'}>
                        {GOAL_TYPES[x.quest_type]}
                      </Badge>
                      {x.due_date && (
                        <Badge tone={overdue(x.due_date) ? 'ember' : 'muted'} className="num gap-1">
                          <CalendarDays className="h-3 w-3" aria-hidden />
                          {overdue(x.due_date) ? 'Overdue ' : 'Due '}
                          {x.due_date}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-[#FAFAFA]">{x.title}</p>
                    {x.notes && <p className="mt-0.5 text-xs text-[#A1A1AA]">{x.notes}</p>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Mark "${x.title}" done`}
                      title="Mark done"
                      disabled={busy}
                      onClick={() => run(() => api('/api/goals', { method: 'PATCH', body: { id: x.id, status: 'done' } }), 'Goal marked done')}
                    >
                      <Check className="h-4 w-4 text-[#22C55E]" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Drop "${x.title}"`}
                      title="Drop goal"
                      disabled={busy}
                      onClick={() => run(() => api('/api/goals', { method: 'PATCH', body: { id: x.id, status: 'dropped' } }), 'Goal dropped')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
            {done.length > 0 && (
              <div className="pt-3">
                <p className="label-caps mb-2">Recently finished</p>
                <ul className="space-y-1.5">
                  {done.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 text-xs text-[#71717A]">
                      <Check className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden />
                      <span className="line-through">{x.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <form onSubmit={addGoal} className="order-1 h-fit space-y-3 rounded-xl border border-[#222228] bg-[#111114] p-4 lg:sticky lg:top-16 lg:order-2">
            <h2 className="text-sm font-semibold text-[#FAFAFA]">New goal</h2>
            <div>
              <Label htmlFor="gt">Title</Label>
              <Input
                id="gt"
                required
                maxLength={160}
                value={g.title}
                onChange={(e) => setG({ ...g, title: e.target.value })}
                placeholder="e.g. Ship auth API migration"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="gk">Priority</Label>
                <Select
                  id="gk"
                  value={g.questType}
                  onChange={(e) => setG({ ...g, questType: e.target.value as GoalLite['quest_type'] })}
                >
                  {Object.entries(GOAL_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="gd">Due date</Label>
                <Input id="gd" type="date" value={g.dueDate} onChange={(e) => setG({ ...g, dueDate: e.target.value })} />
              </div>
            </div>
            <div>
              <Label htmlFor="gn">Notes (optional)</Label>
              <Textarea
                id="gn"
                maxLength={400}
                value={g.notes}
                onChange={(e) => setG({ ...g, notes: e.target.value })}
                className="min-h-[60px]"
              />
            </div>
            <Button type="submit" variant="primary" className="w-full" loading={busy}>
              Add goal
            </Button>
            <p className="text-[11px] text-[#71717A]">
              Boss Fight goals deal 2x damage to your weekly target and yield higher XP.
            </p>
          </form>
        </TabsContent>

        <TabsContent value="habits" className="grid gap-5 lg:grid-cols-[1fr_22rem]">
          <div className="order-2 space-y-2.5 lg:order-1">
            {habits.length === 0 ? (
              <Empty icon={<Repeat className="h-7 w-7" />} title="No habits yet">
                Recurring habits automatically schedule onto Today on the days you select.
              </Empty>
            ) : (
              habits.map((x) => (
                <div
                  key={x.id}
                  className={cn('flex items-center gap-3 rounded-xl border border-[#222228] bg-[#111114] p-4', !x.active && 'opacity-50')}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#FAFAFA]">{x.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone="muted">{HABIT_TYPES[x.quest_type]}</Badge>
                      <span className="flex gap-0.5" aria-label={'Repeats on ' + x.days_of_week.map((d) => DAY_NAMES[d]).join(', ')}>
                        {DAYS.map((d, i) => (
                          <span
                            key={i}
                            className={cn(
                              'num flex h-5 w-5 items-center justify-center rounded text-[10px] font-semibold',
                              x.days_of_week.includes(i) ? 'bg-[#F97316]/15 text-[#F97316]' : 'text-[#71717A]',
                            )}
                          >
                            {d}
                          </span>
                        ))}
                      </span>
                    </div>
                  </div>
                  <Switch
                    checked={x.active}
                    aria-label={`${x.active ? 'Pause' : 'Resume'} ${x.title}`}
                    disabled={busy}
                    onCheckedChange={(v) => run(() => api('/api/habits', { method: 'PATCH', body: { id: x.id, active: v } }))}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${x.title}`}
                    disabled={busy}
                    onClick={() => run(() => api(`/api/habits?id=${x.id}`, { method: 'DELETE' }), 'Habit deleted')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={addHabit} className="order-1 h-fit space-y-3 rounded-xl border border-[#222228] bg-[#111114] p-4 lg:sticky lg:top-16 lg:order-2">
            <h2 className="text-sm font-semibold text-[#FAFAFA]">New habit</h2>
            <div>
              <Label htmlFor="ht">Habit</Label>
              <Input
                id="ht"
                required
                maxLength={120}
                value={h.title}
                onChange={(e) => setH({ ...h, title: e.target.value })}
                placeholder="e.g. Read 20 pages"
              />
            </div>
            <div>
              <Label htmlFor="hk">Category</Label>
              <Select
                id="hk"
                value={h.questType}
                onChange={(e) => setH({ ...h, questType: e.target.value as HabitLite['quest_type'] })}
              >
                {Object.entries(HABIT_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-[#A1A1AA]">Schedule</legend>
              <div className="flex gap-1">
                {DAYS.map((d, i) => {
                  const on = h.days.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={on}
                      aria-label={DAY_NAMES[i]}
                      onClick={() => setH({ ...h, days: on ? h.days.filter((x) => x !== i) : [...h.days, i] })}
                      className={cn(
                        'num h-8 flex-1 rounded-md border text-xs font-semibold transition-colors',
                        on
                          ? 'border-[#F97316] bg-[#F97316]/15 text-[#F97316]'
                          : 'border-[#222228] bg-[#18181C] text-[#71717A] hover:border-[#2E2E36]',
                      )}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={h.days.length === 0}>
              Add habit
            </Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
}

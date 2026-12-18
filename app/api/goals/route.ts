import { z } from 'zod';
import { api, body, queryId } from '@/lib/server/api';
import { createGoal, deleteGoal, setGoalStatus } from '@/lib/server/actions';
import { loadTasks } from '@/lib/server/loaders';
import { GoalSchema, IdSchema } from '@/lib/server/schemas';
import { must } from '@/lib/server/util';

export const GET = api(async ({ db, p }) => {
  const [{ goals }, campaigns] = await Promise.all([
    loadTasks(db, p),
    must<Array<{ slug: string; name: string; description: string | null }>>(
      db.from('campaigns').select('slug,name,description').order('name'),
    ),
  ]);
  const order = ['placement', 'startup', 'fitness', 'exam', 'upsc', 'general'];
  campaigns.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
  return {
    goals,
    campaigns,
    activeCampaignSlug: p.campaign?.slug ?? 'general',
  };
});

export const POST = api(async ({ req, db, p }) => createGoal(db, p, await body(req, GoalSchema)));
export const PATCH = api(async ({ req, db, p }) => { const b = await body(req, IdSchema.extend({ status: z.enum(['active', 'done', 'dropped']) })); return { goal: await setGoalStatus(db, p, b.id, b.status) }; });
export const DELETE = api(async ({ req, db, p }) => { await deleteGoal(db, p, queryId(req)); });

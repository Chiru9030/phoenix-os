import { api, body } from '@/lib/server/api';
import { createGoal } from '@/lib/server/actions';
import { ensureDailyState } from '@/lib/server/daily';
import { OnboardSchema, createCharacter } from '@/lib/server/player';

export const POST = api(async ({ req, db, user, dm }) => {
  const input = await body(req, OnboardSchema);
  const p = await createCharacter(db, user.id, input);
  if (input.firstGoal?.trim()) {
    await createGoal(db, p, { title: input.firstGoal.trim(), questType: 'main', tags: [] });
  }
  await ensureDailyState(db, p, dm, new Date(), { skipLiveAi: true });
  return { ok: true, name: p.character.name };
}, { player: false });

import { api, body } from '@/lib/server/api';
import { createGoal } from '@/lib/server/actions';
import { ensureDailyState } from '@/lib/server/daily';
import { OnboardSchema, createCharacter } from '@/lib/server/player';

export const POST = api(
  async ({ req, db, user, dm, timeDb }) => {
    const input = await body(req, OnboardSchema);
    const p = await timeDb(() => createCharacter(db, user.id, input));
    if (input.firstGoal?.trim()) {
      await timeDb(() =>
        createGoal(db, p, { title: input.firstGoal!.trim(), questType: 'main', tags: [] }, new Date(), {
          skipCountCheck: true,
          skipMaterialize: true,
        }),
      );
    }
    await timeDb(() =>
      ensureDailyState(db, p, dm, new Date(), { skipLiveAi: true, skipExpiryCleanup: true }),
    );
    return { ok: true, name: p.character.name };
  },
  { player: false },
);

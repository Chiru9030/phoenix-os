import { z } from 'zod';
import { api, body } from '@/lib/server/api';
import { completeQuest } from '@/lib/server/quests';

const CompleteQuestSchema = z.object({
  questId: z.string().uuid(),
  focusDurationSec: z.number().finite().min(0).max(14_400).optional(),
  focusReachedZero: z.boolean().optional(),
});

export const POST = api(async ({ req, db, p, timeDb }) => {
  const input = await body(req, CompleteQuestSchema);
  const focusOpts =
    input.focusDurationSec !== undefined || input.focusReachedZero !== undefined
      ? { durationSec: input.focusDurationSec, reachedZero: input.focusReachedZero }
      : undefined;
  return timeDb(() => completeQuest(db, p, input.questId, new Date(), focusOpts));
});

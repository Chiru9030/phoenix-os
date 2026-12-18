import { api } from '@/lib/server/api';
import { formatDayBootstrap } from '@/lib/server/bootstrap';
import { ensureDailyState } from '@/lib/server/daily';

export const GET = api(async ({ db, p, dm, timeDb }) => {
  const day = await timeDb(() => ensureDailyState(db, p, dm));
  return formatDayBootstrap(p, day);
});

import { api } from '@/lib/server/api';

export const POST = api(async ({ dm }) => {
  return dm.ping();
});

import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { admin } from '@/lib/supabase/admin';
import { adminConfigured, supabaseConfigured } from '@/lib/env';
import { dungeonMaster } from './dm';
import { ensureProfile, loadPlayer, type Player } from './player';
import { ensureDailyState, type DayState } from './daily';
import { playerView } from './view';
import { must } from './util';

export const currentUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});
export async function requireUserPage() {
  if (!supabaseConfigured() || !adminConfigured()) redirect('/setup');
  const user = await currentUser();
  if (!user) redirect('/login');
  await ensureProfile(admin(), user);
  return user;
}
/** Signed in AND has a character; otherwise sends the visitor to the right place. */
export const requirePlayerPage = cache(async (): Promise<Player> => {
  if (!supabaseConfigured() || !adminConfigured()) redirect('/setup');
  const user = await currentUser();
  if (!user) redirect('/login');
  const db = admin();
  const p = await loadPlayer(db, user.id);
  if (!p) {
    await ensureProfile(db, user);
    redirect('/onboarding');
  }
  if (!p.character.onboarded) redirect('/onboarding');
  return p;
});
/** One load per request, shared by layout + page: rolls the day over if needed, skipping redundant player reloads. */
export const getGameState = cache(async (): Promise<{ p: Player; day: DayState; view: ReturnType<typeof playerView> }> => {
  const p0 = await requirePlayerPage();
  const day = await ensureDailyState(admin(), p0, dungeonMaster());
  const p = day.event?.event_type === 'treasure_chest'
    ? ((await loadPlayer(admin(), p0.profile.id)) ?? p0)
    : p0;
  return { p, day, view: playerView(p, day.today) };
});

export const loadGameNotifications = cache(async () => {
  const user = await currentUser();
  if (!user) return [];
  return must<Array<{ id: string; notif_type: string; title: string; body: string | null; is_read: boolean; created_at: string }>>(
    admin()
      .from('notifications')
      .select('id,notif_type,title,body,is_read,created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(12),
  );
});

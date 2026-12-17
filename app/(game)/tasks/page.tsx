import { admin } from '@/lib/supabase/admin';
import { getGameState } from '@/lib/server/session';
import { loadTasks } from '@/lib/server/loaders';
import { must } from '@/lib/server/util';
import { PageHeader } from '@/components/ui/primitives';
import { TaskManager, type CampaignChoice } from '@/components/game/TaskManager';

export const metadata = { title: 'Plan' };

export default async function TasksPage() {
  const { p, day } = await getGameState();
  const db = admin();
  const [{ goals, habits }, campaigns] = await Promise.all([
    loadTasks(db, p),
    must<CampaignChoice[]>(db.from('campaigns').select('slug,name,description').order('name')),
  ]);
  const order = ['general', 'fitness', 'placement', 'startup', 'upsc', 'exam'];
  campaigns.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));

  return (
    <>
      <PageHeader
        title="Plan"
        subtitle="Manage active goals, recurring habits, and your weekly campaign target."
      />
      <TaskManager
        goals={goals}
        habits={habits}
        today={day.today}
        campaigns={campaigns}
        activeCampaignSlug={p.campaign?.slug ?? 'general'}
        boss={day.boss}
      />
    </>
  );
}

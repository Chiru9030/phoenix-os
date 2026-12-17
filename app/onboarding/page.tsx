import { redirect } from 'next/navigation';
import { admin } from '@/lib/supabase/admin';
import { loadPlayer } from '@/lib/server/player';
import { requireUserPage } from '@/lib/server/session';
import { must } from '@/lib/server/util';
import { Logo } from '@/components/layout/AppShell';
import { OnboardingWizard, type CampaignOpt } from '@/components/layout/OnboardingWizard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up your execution board' };

export default async function Onboarding() {
  const user = await requireUserPage();
  const p = await loadPlayer(admin(), user.id);
  if (p?.character.onboarded) redirect('/dashboard');

  const campaigns = await must<CampaignOpt[]>(
    admin().from('campaigns').select('slug,name,description,icon').order('name'),
  );
  const order = ['placement', 'startup', 'fitness', 'exam', 'upsc', 'general'];
  campaigns.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const defaultName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (typeof meta.user_name === 'string' && meta.user_name.trim()) ||
    user.email?.split('@')[0]?.trim() ||
    '';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
      <Logo />
      <OnboardingWizard campaigns={campaigns} defaultName={defaultName} />
    </div>
  );
}

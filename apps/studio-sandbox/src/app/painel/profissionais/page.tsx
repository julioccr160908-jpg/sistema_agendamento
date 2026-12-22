import { redirect } from 'next/navigation';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { requireAdminUser } from '@/lib/supabase/auth';
import { getAdminClient } from '@/lib/supabase/public';
import ProfissionaisClient from './ProfissionaisClient';

export const dynamic = 'force-dynamic';

export default async function ProfissionaisPage() {
  try {
    await requireAdminUser();
  } catch {
    redirect('/login?redirectTo=/painel/profissionais');
  }

  const repo = new SupabaseBookingRepo(getAdminClient());
  const [professionals, services] = await Promise.all([
    repo.listAllProfessionals(),
    repo.listAllServices(),
  ]);

  return <ProfissionaisClient initialProfessionals={professionals} initialServices={services} />;
}

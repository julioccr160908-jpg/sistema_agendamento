import { redirect } from 'next/navigation';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { requireAdminUser } from '@/lib/supabase/auth';
import { getAdminClient } from '@/lib/supabase/public';
import DisponibilidadeClient from './DisponibilidadeClient';

export const dynamic = 'force-dynamic';

export default async function DisponibilidadePage() {
  try {
    await requireAdminUser();
  } catch {
    redirect('/login?redirectTo=/painel/disponibilidade');
  }

  const repo = new SupabaseBookingRepo(getAdminClient());
  const businessHours = await repo.listBusinessHours();

  return <DisponibilidadeClient initialBusinessHours={businessHours} />;
}

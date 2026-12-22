import { redirect } from 'next/navigation';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { requireAdminUser } from '@/lib/supabase/auth';
import { getAdminClient } from '@/lib/supabase/public';
import ServicosClient from './ServicosClient';

export const dynamic = 'force-dynamic';

export default async function ServicosPage() {
  try {
    await requireAdminUser();
  } catch {
    redirect('/login?redirectTo=/painel/servicos');
  }

  const repo = new SupabaseBookingRepo(getAdminClient());
  const services = await repo.listAllServices();

  return <ServicosClient initialServices={services} />;
}

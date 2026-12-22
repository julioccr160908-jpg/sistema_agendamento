import { redirect } from 'next/navigation';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { requireAdminUser } from '@/lib/supabase/auth';
import { getAdminClient } from '@/lib/supabase/public';
import AgendamentosClient from './AgendamentosClient';

export const dynamic = 'force-dynamic';

export default async function AgendamentosPage() {
  try {
    await requireAdminUser();
  } catch {
    redirect('/login?redirectTo=/painel/agendamentos');
  }

  const repo = new SupabaseBookingRepo(getAdminClient());
  const bookings = await repo.listAllBookings();

  return <AgendamentosClient initialBookings={bookings} />;
}

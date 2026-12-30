import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SupabaseBookingRepo } from '../supabase/repositories';

// Opt-in explicit flag. Never runs against remote/production Supabase.
const enabled = process.env.SUPABASE_ADMIN_BOOKING_E2E === '1';
const describeE2E = enabled ? describe : describe.skip;

describeE2E('Painel administrativo — transições de status via Supabase local', () => {
  let url: string;
  let serviceRoleKey: string;

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  let serviceId = '';
  const createdBookingIds: string[] = [];

  function adminClient() {
    return createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  function repo() {
    return new SupabaseBookingRepo(adminClient());
  }

  async function seedBooking(hourOffset: number, status: 'pending' | 'confirmed' | 'cancelled' | 'completed') {
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 20);
    start.setUTCHours(hourOffset, 0, 0, 0);
    const end = new Date(start.getTime() + 30 * 60_000);

    const { data, error } = await adminClient()
      .from('bookings')
      .insert({
        service_id: serviceId,
        professional_id: null,
        customer_name: `Admin E2E ${status}`,
        customer_phone: '11999990000',
        customer_email: `admin-e2e-${suffix}-${hourOffset}@example.invalid`,
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        status,
      })
      .select('id')
      .single();
    if (error) throw error;
    createdBookingIds.push(data.id);
    return data.id as string;
  }

  beforeAll(async () => {
    const rawUrl = process.env.SUPABASE_LOCAL_URL;
    const rawService = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
    if (!rawUrl || !rawService) {
      throw new Error('Ambiente Supabase local descartável incompleto.');
    }

    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
      throw new Error('A suíte exige uma URL HTTP de Supabase local descartável.');
    }

    url = parsed.origin;
    serviceRoleKey = rawService;

    const { data, error } = await adminClient()
      .from('services')
      .insert({ name: `Serviço Admin E2E ${suffix}`, duration_min: 30, price_cents: 5000, active: true })
      .select('id')
      .single();
    if (error) throw error;
    serviceId = data.id;
  });

  afterAll(async () => {
    const admin = adminClient();
    if (createdBookingIds.length > 0) {
      await admin.from('bookings').delete().in('id', createdBookingIds);
    }
    if (serviceId) {
      await admin.from('services').delete().eq('id', serviceId);
    }
  });

  it('lista agendamentos criados no banco', async () => {
    const id = await seedBooking(10, 'pending');
    const list = await repo().listAllBookings();
    expect(list.some((b) => b.id === id)).toBe(true);
  });

  it('confirma agendamento pending e persiste status confirmed', async () => {
    const id = await seedBooking(11, 'pending');
    const before = await adminClient().from('bookings').select('updated_at').eq('id', id).single();
    await repo().confirmBooking(id);
    const { data } = await adminClient().from('bookings').select('status, updated_at').eq('id', id).single();
    expect(data?.status).toBe('confirmed');
    expect(new Date(data!.updated_at).getTime()).toBeGreaterThan(new Date(before.data!.updated_at).getTime());
  });

  it('cancela agendamento pending e persiste status cancelled', async () => {
    const id = await seedBooking(12, 'pending');
    const before = await adminClient().from('bookings').select('updated_at').eq('id', id).single();
    await repo().cancelBooking(id);
    const { data } = await adminClient().from('bookings').select('status, updated_at').eq('id', id).single();
    expect(data?.status).toBe('cancelled');
    expect(new Date(data!.updated_at).getTime()).toBeGreaterThan(new Date(before.data!.updated_at).getTime());
  });

  it('cancela agendamento confirmed e persiste status cancelled', async () => {
    const id = await seedBooking(13, 'confirmed');
    await repo().cancelBooking(id);
    const { data } = await adminClient().from('bookings').select('status').eq('id', id).single();
    expect(data?.status).toBe('cancelled');
  });

  it('rejeita confirmação de agendamento cancelled', async () => {
    const id = await seedBooking(14, 'cancelled');
    await expect(repo().confirmBooking(id)).rejects.toThrow();
    const { data } = await adminClient().from('bookings').select('status').eq('id', id).single();
    expect(data?.status).toBe('cancelled');
  });

  it('rejeita cancelamento de agendamento completed', async () => {
    const id = await seedBooking(15, 'completed');
    await expect(repo().cancelBooking(id)).rejects.toThrow();
    const { data } = await adminClient().from('bookings').select('status').eq('id', id).single();
    expect(data?.status).toBe('completed');
  });
});

import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SupabaseBookingRepo } from '../supabase/repositories';
import { getDaySlots } from './slots';

// Opt-in explicit flag. Never runs against remote/production Supabase.
const enabled = process.env.SUPABASE_BOOKING_E2E === '1';
const describeE2E = enabled ? describe : describe.skip;

describeE2E('Fluxo público de agendamento via Supabase local e PostgREST', () => {
  let url: string;
  let anonKey: string;
  let serviceRoleKey: string;

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  let activeServiceId = '';
  let inactiveServiceId = '';
  let activeProId = '';
  let inactiveProId = '';
  let businessHourId = '';
  const createdBookingIds: string[] = [];

  function adminClient() {
    return createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  function anonClient() {
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  function repo() {
    return new SupabaseBookingRepo(adminClient());
  }

  // Próximo dia da semana fixo no futuro (evita conflito com horário mínimo de antecedência)
  function futureWeekdayDate(): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 14);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return d.toISOString().slice(0, 10);
  }

  const testDate = futureWeekdayDate();
  const testWeekday = new Date(`${testDate}T12:00:00Z`).getUTCDay();

  beforeAll(async () => {
    const rawUrl = process.env.SUPABASE_LOCAL_URL;
    const rawAnon = process.env.SUPABASE_LOCAL_ANON_KEY;
    const rawService = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
    if (!rawUrl || !rawAnon || !rawService) {
      throw new Error('Ambiente Supabase local descartável incompleto.');
    }

    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
      throw new Error('A suíte exige uma URL HTTP de Supabase local descartável.');
    }

    url = parsed.origin;
    anonKey = rawAnon;
    serviceRoleKey = rawService;

    const admin = adminClient();

    const { data: sActive, error: e1 } = await admin
      .from('services')
      .insert({ name: `Serviço Ativo ${suffix}`, duration_min: 30, price_cents: 5000, active: true })
      .select('id')
      .single();
    if (e1) throw e1;
    activeServiceId = sActive.id;

    const { data: sInactive, error: e2 } = await admin
      .from('services')
      .insert({ name: `Serviço Inativo ${suffix}`, duration_min: 30, price_cents: 5000, active: false })
      .select('id')
      .single();
    if (e2) throw e2;
    inactiveServiceId = sInactive.id;

    const { data: pActive, error: e3 } = await admin
      .from('professionals')
      .insert({
        name: `Prof Ativo ${suffix}`,
        slug: `booking-e2e-active-${suffix}`,
        email: `active-${suffix}@example.invalid`,
        phone: '11999991111',
        active: true,
      })
      .select('id')
      .single();
    if (e3) throw e3;
    activeProId = pActive.id;

    const { data: pInactive, error: e4 } = await admin
      .from('professionals')
      .insert({
        name: `Prof Inativo ${suffix}`,
        slug: `booking-e2e-inactive-${suffix}`,
        email: `inactive-${suffix}@example.invalid`,
        phone: '11999992222',
        active: false,
      })
      .select('id')
      .single();
    if (e4) throw e4;
    inactiveProId = pInactive.id;

    const { error: e5 } = await admin.from('professional_services').insert([
      { professional_id: activeProId, service_id: activeServiceId },
      { professional_id: inactiveProId, service_id: activeServiceId },
    ]);
    if (e5) throw e5;

    const { data: bh, error: e6 } = await admin
      .from('business_hours')
      .insert({
        professional_id: activeProId,
        weekday: testWeekday,
        start_time: '09:00',
        end_time: '12:00',
      })
      .select('id')
      .single();
    if (e6) throw e6;
    businessHourId = bh.id;
  });

  afterAll(async () => {
    const admin = adminClient();
    if (createdBookingIds.length > 0) {
      await admin.from('bookings').delete().in('id', createdBookingIds);
    }
    if (businessHourId) {
      await admin.from('business_hours').delete().eq('id', businessHourId);
    }
    const proIds = [activeProId, inactiveProId].filter(Boolean);
    if (proIds.length > 0) {
      await admin.from('professional_services').delete().in('professional_id', proIds);
      await admin.from('professionals').delete().in('id', proIds);
    }
    const svcIds = [activeServiceId, inactiveServiceId].filter(Boolean);
    if (svcIds.length > 0) {
      await admin.from('services').delete().in('id', svcIds);
    }
  });

  it('Cenário A — catálogo lista apenas serviços e profissionais ativos sem expor PII', async () => {
    const services = await repo().listActiveServices();
    expect(services.some((s) => s.id === activeServiceId)).toBe(true);
    expect(services.some((s) => s.id === inactiveServiceId)).toBe(false);

    const pros = await repo().listActiveProfessionalsForService(activeServiceId);
    expect(pros.some((p) => p.id === activeProId)).toBe(true);
    expect(pros.some((p) => p.id === inactiveProId)).toBe(false);

    const anonCheck = await anonClient()
      .from('professionals')
      .select('email')
      .eq('id', activeProId);
    expect(anonCheck.error?.code).toBe('42501');
  });

  it('Cenário B — disponibilidade retorna horários válidos do dia de funcionamento', async () => {
    const res = await getDaySlots(
      { serviceId: activeServiceId, professionalId: activeProId, date: testDate },
      repo(),
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.daySlots.slots.some((slot) => slot.status === 'available')).toBe(true);
    }
  });

  it('Cenário C — cria agendamento válido e confirma persistência', async () => {
    const startsAt = `${testDate}T12:00:00.000Z`;
    const endsAt = `${testDate}T12:30:00.000Z`;
    const { data, error } = await adminClient()
      .from('bookings')
      .insert({
        service_id: activeServiceId,
        professional_id: activeProId,
        customer_name: 'Cliente E2E',
        customer_phone: '11988887777',
        customer_email: `cliente-${suffix}@example.invalid`,
        starts_at: startsAt,
        ends_at: endsAt,
        status: 'pending',
      })
      .select('id, service_id, professional_id, status')
      .single();

    expect(error).toBeNull();
    expect(data?.id).toBeTruthy();
    if (data?.id) createdBookingIds.push(data.id);
    expect(data?.service_id).toBe(activeServiceId);
    expect(data?.professional_id).toBe(activeProId);
  });

  it('Cenário D — rejeita double-booking com o mesmo profissional (SQLSTATE 23P01)', async () => {
    const startsAt = `${testDate}T12:00:00.000Z`;
    const endsAt = `${testDate}T12:30:00.000Z`;
    const { error } = await adminClient().from('bookings').insert({
      service_id: activeServiceId,
      professional_id: activeProId,
      customer_name: 'Cliente Conflito',
      customer_phone: '11988886666',
      starts_at: startsAt,
      ends_at: endsAt,
      status: 'pending',
    });

    expect(error?.code).toBe('23P01');
  });

  it('Cenário E — rejeita double-booking sem profissional (professional_id = null, SQLSTATE 23P01)', async () => {
    const startsAt = `${testDate}T13:00:00.000Z`;
    const endsAt = `${testDate}T13:30:00.000Z`;

    const first = await adminClient()
      .from('bookings')
      .insert({
        service_id: activeServiceId,
        professional_id: null,
        customer_name: 'Cliente Sem Prof 1',
        customer_phone: '11988885555',
        starts_at: startsAt,
        ends_at: endsAt,
        status: 'pending',
      })
      .select('id')
      .single();

    expect(first.error).toBeNull();
    if (first.data?.id) createdBookingIds.push(first.data.id);

    const second = await adminClient().from('bookings').insert({
      service_id: activeServiceId,
      professional_id: null,
      customer_name: 'Cliente Sem Prof 2',
      customer_phone: '11988884444',
      starts_at: startsAt,
      ends_at: endsAt,
      status: 'pending',
    });

    expect(second.error?.code).toBe('23P01');
  });
});

/**
 * Testes de getDaySlots — o orquestrador que valida serviço/profissional/
 * vinculação e monta o SlotContext antes de chamar computeDaySlots.
 * Usa um repositório em memória que satisfaz SlotRepository.
 */
import { describe, expect, it } from 'vitest';
import { getDaySlots, type SlotRepository } from './slots';
import type { Booking, BusinessHour, Holiday, TimeOff } from '../domain/types';

const TZ = 'America/Sao_Paulo';

interface RepoState {
  service: { id: string; durationMin: number; active: boolean } | null;
  professional: { id: string; active: boolean } | null;
  linkedProfessionals: { id: string }[];
  businessHours: BusinessHour[];
  holidays: Holiday[];
  timeOffs: TimeOff[];
  bookings: Booking[];
  /** Override opcional de antecedência mínima (padrão 0). */
  minLeadTimeHours?: number;
}

function makeRepo(state: RepoState): SlotRepository {
  return {
    findServiceById: async (id) =>
      state.service && state.service.id === id ? state.service : null,
    findProfessionalById: async (id) =>
      state.professional && state.professional.id === id ? state.professional : null,
    listActiveProfessionalsForService: async () => state.linkedProfessionals,
    findSettings: async () => ({
      timezone: TZ,
      slotGranularityMin: 60,
      bufferMin: 0,
      minLeadTimeHours: state.minLeadTimeHours ?? 0,
      maxAdvanceDays: 60,
    }),
    loadSlotContext: async () => ({
      date: '2025-01-10',
      timezone: TZ,
      businessHours: state.businessHours,
      holidays: state.holidays,
      timeOffs: state.timeOffs,
      existingBookings: state.bookings,
    }),
  };
}

const happyState: RepoState = {
  service: { id: 'svc-1', durationMin: 60, active: true },
  professional: { id: 'prof-1', active: true },
  linkedProfessionals: [{ id: 'prof-1' }],
  businessHours: [
    {
      id: 'bh1',
      professionalId: null,
      weekday: 5, // sexta
      startTime: '09:00',
      endTime: '12:00',
      breakStart: null,
      breakEnd: null,
    },
  ],
  holidays: [],
  timeOffs: [],
  bookings: [],
};

describe('getDaySlots', () => {
  // now fixo anterior ao dia de teste — sem ele, o default `new Date()` (2026)
  // deixaria todos os slots de 2025 como 'blocked' pela antecedência mínima.
  const NOW = new Date('2025-01-09T12:00:00Z');

  it('calcula a grade de slots no caminho feliz (com profissional)', async () => {
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: 'prof-1', date: '2025-01-10', now: NOW },
      makeRepo(happyState),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.daySlots.date).toBe('2025-01-10');
    expect(res.daySlots.professionalId).toBe('prof-1');
    expect(res.daySlots.slots.map((s) => s.label)).toEqual(['09:00', '10:00', '11:00']);
    expect(res.daySlots.slots.every((s) => s.status === 'available')).toBe(true);
  });

  it('calcula a grade sem profissional (professionalId null)', async () => {
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo(happyState),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.daySlots.professionalId).toBeNull();
    expect(res.daySlots.slots).toHaveLength(3);
  });

  it('serviço inexistente → SERVICE_INACTIVE', async () => {
    const res = await getDaySlots(
      { serviceId: 'nope', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo(happyState),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SERVICE_INACTIVE');
  });

  it('serviço inativo → SERVICE_INACTIVE', async () => {
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo({ ...happyState, service: { id: 'svc-1', durationMin: 60, active: false } }),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SERVICE_INACTIVE');
  });

  it('profissional inexistente/inativo → PROFESSIONAL_INACTIVE', async () => {
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: 'ghost', date: '2025-01-10', now: NOW },
      makeRepo(happyState),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('PROFESSIONAL_INACTIVE');
  });

  it('profissional não vinculado ao serviço → PROFESSIONAL_INACTIVE', async () => {
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: 'prof-1', date: '2025-01-10', now: NOW },
      makeRepo({ ...happyState, linkedProfessionals: [{ id: 'prof-other' }] }),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('PROFESSIONAL_INACTIVE');
    expect(res.error.message).toBe('Profissional não atende este serviço.');
  });

  it('respeita "now" injetado para a antecedência mínima', async () => {
    // now = 09/01 12:00Z + minLead 24h → limite = 10/01 12:00Z = 09:00 SP.
    // 09:00 está exatamente no limite (não é < minStart) → available;
    // 10:00 (uma hora depois do limite) também.
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo({ ...happyState, minLeadTimeHours: 24 }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.daySlots.slots.find((s) => s.label === '09:00')?.status).toBe('available');
    expect(res.daySlots.slots.find((s) => s.label === '10:00')?.status).toBe('available');
  });

  it('agendamentos existentes no contexto aparecem como booked', async () => {
    const booking: Booking = {
      id: 'b1',
      serviceId: 'svc-1',
      professionalId: null,
      customerName: 'x',
      customerPhone: '1',
      customerEmail: null,
      startsAtUtc: '2025-01-10T12:00:00.000Z', // 09:00 SP
      endsAtUtc: '2025-01-10T13:00:00.000Z',
      status: 'confirmed',
      notes: null,
      createdAtUtc: '',
    };
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo({ ...happyState, bookings: [booking] }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.daySlots.slots.find((s) => s.label === '09:00')?.status).toBe('booked');
    expect(res.daySlots.slots.find((s) => s.label === '10:00')?.status).toBe('available');
  });

  it('feriado no contexto → dia sem slots', async () => {
    const holiday: Holiday = {
      id: 'h1',
      date: '2025-01-10',
      name: 'Feriado',
      recurringYearly: false,
    };
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo({ ...happyState, holidays: [holiday] }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.daySlots.slots).toEqual([]);
  });

  it('time off no contexto → slots cobertos bloqueados', async () => {
    const timeOff: TimeOff = {
      id: 't1',
      professionalId: null,
      startsAt: '2025-01-10T12:00:00.000Z', // 09:00 SP
      endsAt: '2025-01-10T13:00:00.000Z', // 10:00 SP
      reason: null,
    };
    const res = await getDaySlots(
      { serviceId: 'svc-1', professionalId: null, date: '2025-01-10', now: NOW },
      makeRepo({ ...happyState, timeOffs: [timeOff] }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.daySlots.slots.find((s) => s.label === '09:00')?.status).toBe('blocked');
    expect(res.daySlots.slots.find((s) => s.label === '10:00')?.status).toBe('available');
  });
});

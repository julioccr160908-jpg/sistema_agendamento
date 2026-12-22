/**
 * Testes de businessDayUtcBounds — limites UTC que cobrem um dia de negócio
 * com margem, e de createBooking — caso de uso de criação com revalidação
 * server-side e captura da corrida (23P01 → SLOT_TAKEN amigável).
 */
import { describe, expect, it } from 'vitest';
import { businessDayUtcBounds, zonedToUtc } from './slots';
import {
  createBooking,
  type BookingRepository,
  type BookingValidationData,
} from './booking-service';
import { BookingError } from './errors';
import type { Booking, BookingSettings, Service } from '../domain/types';

const TZ = 'America/Sao_Paulo';

describe('businessDayUtcBounds', () => {
  it('cobre todo o dia de São Paulo com margem (UTC-3)', () => {
    const { fromUtcIso, toUtcIso } = businessDayUtcBounds('2025-01-10', TZ);
    // Início do dia local = 03:00Z de 10/01; com margem de 12h → 15:00Z de 09/01.
    expect(fromUtcIso).toBe('2025-01-09T15:00:00.000Z');
    // Fim do dia local (24*60min) = 03:00Z de 11/01; com margem de 12h → 15:00Z de 11/01.
    expect(toUtcIso).toBe('2025-01-11T15:00:00.000Z');
  });

  it('as margens contêm os limites exatos do dia (from < início do dia < fim < to)', () => {
    const { fromUtcIso, toUtcIso } = businessDayUtcBounds('2025-06-15', 'Asia/Tokyo'); // UTC+9
    const dayStart = zonedToUtc('2025-06-15', 0, 'Asia/Tokyo'); // 15/06 15:00Z do dia 14
    const dayEnd = zonedToUtc('2025-06-15', 24 * 60, 'Asia/Tokyo'); // 16/06 15:00Z
    expect(new Date(fromUtcIso).getTime()).toBeLessThan(dayStart.getTime());
    expect(new Date(toUtcIso).getTime()).toBeGreaterThan(dayEnd.getTime());
  });

  it('margem é de 12h de cada lado', () => {
    const { fromUtcIso, toUtcIso } = businessDayUtcBounds('2025-01-10', TZ);
    const dayStart = zonedToUtc('2025-01-10', 0, TZ).getTime();
    const dayEnd = zonedToUtc('2025-01-10', 24 * 60, TZ).getTime();
    expect(new Date(fromUtcIso).getTime()).toBe(dayStart - 12 * 3_600_000);
    expect(new Date(toUtcIso).getTime()).toBe(dayEnd + 12 * 3_600_000);
  });
});

/** Estado mutável para o repo de teste do createBooking. */
interface BookingRepoState {
  service: Service | null;
  professional: { id: string; active: boolean } | null;
  settings: BookingSettings | null;
  bookings: Booking[];
  timeOffs: { startsAt: string; endsAt: string; professionalId: string | null }[];
  holidays: { date: string; recurringYearly: boolean }[];
  /** Simula a constraint: se true, insertBooking lança BookingError('SLOT_TAKEN'). */
  throwOnInsert: BookingError | null;
  inserted: (input: { startsAtUtc: string; endsAtUtc: string }) => void;
}

function makeBookingRepo(state: BookingRepoState): BookingRepository {
  return {
    findServiceById: async (id) =>
      state.service && state.service.id === id ? state.service : null,
    findProfessionalById: async (id) =>
      state.professional && state.professional.id === id ? state.professional : null,
    findSettings: async () => state.settings,
    findBookingsForDay: async () => state.bookings,
    findTimeOffsForDay: async () => state.timeOffs,
    findHolidaysForDay: async () => state.holidays,
    insertBooking: async (input) => {
      if (state.throwOnInsert) throw state.throwOnInsert;
      const booking: Booking = {
        id: 'new-booking',
        serviceId: input.serviceId,
        professionalId: input.professionalId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail,
        startsAtUtc: input.startsAtUtc,
        endsAtUtc: new Date(
          new Date(input.startsAtUtc).getTime() + 60 * 60_000,
        ).toISOString(),
        status: 'pending',
        notes: input.notes,
        createdAtUtc: '',
      };
      state.inserted({ startsAtUtc: input.startsAtUtc, endsAtUtc: booking.endsAtUtc });
      return booking;
    },
  };
}

function baseBookingInput() {
  return {
    serviceId: 'svc-1',
    professionalId: null,
    customerName: 'Maria',
    customerPhone: '+5511999999999',
    customerEmail: null,
    // 10/01/2025 10:00 SP = 13:00Z (sexta)
    startsAtUtc: '2025-01-10T13:00:00.000Z',
    notes: null,
  };
}

const baseState: BookingRepoState = {
  service: { id: 'svc-1', name: 'Test Service', description: null, durationMin: 60, priceCents: 0, active: true, sortOrder: 0 },
  professional: null,
  settings: {
    timezone: TZ,
    slotGranularityMin: 30,
    bufferMin: 0,
    minLeadTimeHours: 0,
    maxAdvanceDays: 60,
    showPrices: false,
  },
  bookings: [],
  timeOffs: [],
  holidays: [],
  throwOnInsert: null,
  inserted: () => {},
};

describe('createBooking', () => {
  it('cria agendamento no caminho feliz', async () => {
    let insertedEndsAt = '';
    const state: BookingRepoState = { ...baseState, inserted: (i) => (insertedEndsAt = i.endsAtUtc) };
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.booking.id).toBe('new-booking');
    expect(res.booking.status).toBe('pending');
    // endsAt calculado = startsAt + 60min
    expect(insertedEndsAt).toBe('2025-01-10T14:00:00.000Z');
  });

  it('serviço inexistente → SERVICE_INACTIVE', async () => {
    const res = await createBooking(
      { ...baseBookingInput(), serviceId: 'nope' },
      makeBookingRepo(baseState),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SERVICE_INACTIVE');
  });

  it('profissional inativo → PROFESSIONAL_INACTIVE', async () => {
    const state: BookingRepoState = {
      ...baseState,
      professional: { id: 'prof-1', active: false },
    };
    const res = await createBooking(
      { ...baseBookingInput(), professionalId: 'prof-1' },
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('PROFESSIONAL_INACTIVE');
  });

  it('antecedência mínima violada → LEAD_TIME_VIOLATED', async () => {
    const state: BookingRepoState = {
      ...baseState,
      settings: { ...baseState.settings!, minLeadTimeHours: 24 },
    };
    // now = 09/01 12:00Z; startsAt = 10/01 13:00Z → 25h depois → passa.
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(true);
    // startsAt = 10/01 12:00Z → exatamente 24h → passa (limite inclusive).
    const resEdge = await createBooking(
      { ...baseBookingInput(), startsAtUtc: '2025-01-10T12:00:00.000Z' },
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(resEdge.ok).toBe(true);
    // startsAt = 10/01 11:00Z → 23h → viola.
    const res2 = await createBooking(
      { ...baseBookingInput(), startsAtUtc: '2025-01-10T11:00:00.000Z' },
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res2.ok).toBe(false);
    if (res2.ok) return;
    expect(res2.error.code).toBe('LEAD_TIME_VIOLATED');
  });

  it('fora do horizonte → OUT_OF_HORIZON', async () => {
    const state: BookingRepoState = {
      ...baseState,
      settings: { ...baseState.settings!, maxAdvanceDays: 30 },
    };
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2024-12-01T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('OUT_OF_HORIZON');
  });

  it('feriado → SLOT_UNAVAILABLE', async () => {
    const state: BookingRepoState = {
      ...baseState,
      holidays: [{ date: '2025-01-10', recurringYearly: false }],
    };
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('time off cobrindo o horário → SLOT_UNAVAILABLE', async () => {
    const state: BookingRepoState = {
      ...baseState,
      timeOffs: [
        {
          startsAt: '2025-01-10T12:00:00.000Z',
          endsAt: '2025-01-10T16:00:00.000Z',
          professionalId: null,
        },
      ],
    };
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('conflito com agendamento existente → SLOT_TAKEN', async () => {
    const existing: Booking = {
      id: 'b-existing',
      serviceId: 'svc-1',
      professionalId: null,
      customerName: 'João',
      customerPhone: '1',
      customerEmail: null,
      startsAtUtc: '2025-01-10T13:00:00.000Z',
      endsAtUtc: '2025-01-10T14:00:00.000Z',
      status: 'confirmed',
      notes: null,
      createdAtUtc: '',
    };
    const state: BookingRepoState = { ...baseState, bookings: [existing] };
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SLOT_TAKEN');
  });

  it('corrida: insert lança BookingError(SLOT_TAKEN) → resultado amigável, não exceção', async () => {
    const state: BookingRepoState = {
      ...baseState,
      throwOnInsert: new BookingError('SLOT_TAKEN', 'Horário acabou de ser reservado.'),
    };
    const res = await createBooking(
      baseBookingInput(),
      makeBookingRepo(state),
      new Date('2025-01-09T12:00:00Z'),
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('SLOT_TAKEN');
    expect(res.error.message).toBe('Horário acabou de ser reservado.');
  });

  it('erro não-domínio no insert propaga (não engolir bugs)', async () => {
    const state: BookingRepoState = {
      ...baseState,
      throwOnInsert: new Error('falha inesperada no banco') as unknown as BookingError,
    };
    await expect(
      createBooking(
        baseBookingInput(),
        makeBookingRepo(state),
        new Date('2025-01-09T12:00:00Z'),
      ),
    ).rejects.toThrow('falha inesperada no banco');
  });

  it('concorrência: o repositório atômico aceita apenas uma reserva', async () => {
    let inserted = false;
    const repo = makeBookingRepo({ ...baseState, throwOnInsert: null, inserted: () => {} });
    const atomicRepo: BookingRepository = {
      ...repo,
      insertBooking: async (input, endsAtUtc) => {
        if (inserted) throw new BookingError('SLOT_TAKEN', 'Horário acabou de ser reservado.');
        inserted = true;
        return repo.insertBooking(input, endsAtUtc);
      },
    };
    const results = await Promise.all([
      createBooking(baseBookingInput(), atomicRepo, new Date('2025-01-09T12:00:00Z')),
      createBooking(baseBookingInput(), atomicRepo, new Date('2025-01-09T12:00:00Z')),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import {
  type SlotContext,
  computeDaySlots,
  isHoliday,
  utcToZonedDate,
  weekdayOf,
  zonedToUtc,
} from './slots';
import type { Booking, BusinessHour, Holiday, TimeOff } from '../domain/types';

const TZ = 'America/Sao_Paulo'; // UTC-3 o ano todo em 2025 (sem DST desde 2019)

const baseBH: BusinessHour[] = [
  {
    id: 'bh1',
    professionalId: null,
    weekday: 5, // sexta
    startTime: '09:00',
    endTime: '18:00',
    breakStart: '12:00',
    breakEnd: '13:00',
  },
];

function ctx(overrides: Partial<SlotContext> = {}): SlotContext {
  return {
    date: '2025-01-10', // sexta-feira
    timezone: TZ,
    serviceDurationMin: 60,
    slotGranularityMin: 60,
    bufferMin: 0,
    minLeadTimeHours: 0,
    maxAdvanceDays: 60,
    now: new Date('2025-01-09T12:00:00Z'),
    businessHours: baseBH,
    holidays: [],
    timeOffs: [],
    existingBookings: [],
    ...overrides,
  };
}

describe('zonedToUtc / utcToZonedDate (fuso)', () => {
  it('converte 09:00 de São Paulo para 12:00 UTC', () => {
    expect(zonedToUtc('2025-01-10', 9 * 60, TZ).toISOString()).toBe('2025-01-10T12:00:00.000Z');
  });

  it('converte de volta para a mesma data de negócio', () => {
    const utc = zonedToUtc('2025-01-10', 9 * 60, TZ);
    expect(utcToZonedDate(utc, TZ)).toBe('2025-01-10');
  });

  it('weekdayOf: 2025-01-10 é sexta (5)', () => {
    expect(weekdayOf('2025-01-10')).toBe(5);
  });
});

describe('computeDaySlots', () => {
  it('gera slots na granularidade respeitando pausa de almoço', () => {
    const { slots } = computeDaySlots(ctx());
    const labels = slots.map((s) => s.label);
    // 09–12 e 13–18 com slots de 60min
    expect(labels).toEqual(['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00']);
    expect(slots.every((s) => s.status === 'available')).toBe(true);
  });

  it('gera slots em múltiplos períodos independentes no mesmo dia', () => {
    const { slots } = computeDaySlots(ctx({
      businessHours: [
        { ...baseBH[0]!, id: 'morning', startTime: '09:00', endTime: '12:00', breakStart: null, breakEnd: null },
        { ...baseBH[0]!, id: 'afternoon', startTime: '13:00', endTime: '17:00', breakStart: null, breakEnd: null },
      ],
    }));
    expect(slots.map((slot) => slot.label)).toEqual(['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00']);
  });

  it('slot que não cabe na janela não é oferecido (17:00 + 60min = 18:00 ok; com 90min não)', () => {
    const { slots } = computeDaySlots(ctx({ serviceDurationMin: 90, slotGranularityMin: 30 }));
    const labels = slots.map((s) => s.label);
    expect(labels).not.toContain('17:00'); // 17:00 + 90 > 18:00
    expect(labels).toContain('16:30');
  });

  it('dia sem expediente não gera slots', () => {
    const { slots } = computeDaySlots(ctx({ date: '2025-01-11' })); // sábado
    expect(slots).toEqual([]);
  });

  it('feriado bloqueia o dia', () => {
    const holidays: Holiday[] = [{ id: 'h1', date: '2025-01-10', name: 'Teste', recurringYearly: false }];
    const { slots } = computeDaySlots(ctx({ holidays }));
    expect(slots).toEqual([]);
  });

  it('feriado recorrente bloqueia por MM-DD', () => {
    const holidays: Holiday[] = [{ id: 'h1', date: '2000-01-10', name: 'Aniversário cidade', recurringYearly: true }];
    const { slots } = computeDaySlots(ctx({ holidays }));
    expect(slots).toEqual([]);
  });

  it('isHoliday distingue recorrente de pontual', () => {
    const holidays: Holiday[] = [
      { id: 'a', date: '2025-01-10', name: 'Pontual', recurringYearly: false },
      { id: 'b', date: '2000-12-25', name: 'Natal', recurringYearly: true },
    ];
    expect(isHoliday('2025-01-10', holidays)).toBe(true);
    expect(isHoliday('2025-12-25', holidays)).toBe(true); // recorrente
    expect(isHoliday('2026-01-10', holidays)).toBe(false); // pontual de 2025
  });

  it('agendamento existente marca slot como booked', () => {
    const booking: Booking = {
      id: 'b1',
      serviceId: 's1',
      professionalId: null,
      customerName: 'x',
      customerPhone: '1199999999',
      customerEmail: null,
      startsAtUtc: '2025-01-10T14:00:00.000Z', // 11:00 em SP
      endsAtUtc: '2025-01-10T15:00:00.000Z',
      status: 'confirmed',
      notes: null,
      createdAtUtc: '2025-01-01T00:00:00Z',
    };
    const { slots } = computeDaySlots(ctx({ existingBookings: [booking] }));
    const booked = slots.find((s) => s.label === '11:00');
    const free = slots.find((s) => s.label === '10:00');
    expect(booked?.status).toBe('booked');
    expect(free?.status).toBe('available');
  });

  it('buffer expande o bloqueio ao redor de agendamentos', () => {
    const booking: Booking = {
      id: 'b1',
      serviceId: 's1',
      professionalId: null,
      customerName: 'x',
      customerPhone: '1199999999',
      customerEmail: null,
      startsAtUtc: '2025-01-10T14:00:00.000Z', // 11:00 SP
      endsAtUtc: '2025-01-10T15:00:00.000Z',
      status: 'confirmed',
      notes: null,
      createdAtUtc: '2025-01-01T00:00:00Z',
    };
    const { slots } = computeDaySlots(ctx({ existingBookings: [booking], bufferMin: 60 }));
    // 10:00 termina 11:00 — com buffer 60, conflita com [10:00, 12:00] expandido → booked
    expect(slots.find((s) => s.label === '10:00')?.status).toBe('booked');
  });

  it('time off bloqueia slots cobertos', () => {
    const timeOff: TimeOff = {
      id: 't1',
      professionalId: null,
      startsAt: '2025-01-10T14:00:00.000Z', // 11:00 SP
      endsAt: '2025-01-10T16:00:00.000Z', // 13:00 SP
      reason: 'Almoço estendido',
    };
    const { slots } = computeDaySlots(ctx({ timeOffs: [timeOff] }));
    expect(slots.find((s) => s.label === '11:00')?.status).toBe('blocked');
    // 12:00 está dentro da pausa de almoço (12:00–13:00) → slot nem é gerado
    expect(slots.find((s) => s.label === '12:00')).toBeUndefined();
    expect(slots.find((s) => s.label === '10:00')?.status).toBe('available');
  });

  it('antecedência mínima bloqueia slots próximos demais', () => {
    // now = 09/01 12:00Z; minLead 24h → só pode a partir de 10/01 12:00Z = 09:00 SP
    const { slots } = computeDaySlots(ctx({ minLeadTimeHours: 24 }));
    // 09:00 SP = 12:00Z → exatamente o limite → available (>= minStart é falso apenas se <
    expect(slots.find((s) => s.label === '09:00')?.status).toBe('available');
    // Todos os slots deste dia são >= limite, então todos disponíveis; testar bloqueio real:
    const { slots: slots2 } = computeDaySlots(ctx({ minLeadTimeHours: 30 }));
    expect(slots2.find((s) => s.label === '09:00')?.status).toBe('blocked'); // 12Z < 11/01 18Z? sim → blocked
  });

  it('horizonte máximo bloqueia datas distantes', () => {
    const { slots } = computeDaySlots(
      ctx({ date: '2025-01-10', maxAdvanceDays: 0, now: new Date('2025-01-10T00:00:00Z') }),
    );
    // maxStart = now + 0 → todos os slots do dia começam depois de now → blocked
    expect(slots.every((s) => s.status === 'blocked')).toBe(true);
  });
});

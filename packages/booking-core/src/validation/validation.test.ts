import { describe, expect, it } from 'vitest';
import {
  availabilityQuerySchema,
  bookingSettingsSchema,
  createBookingInputSchema,
} from './index';

describe('createBookingInputSchema', () => {
  const valid = {
    serviceId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
    professionalId: null,
    customerName: '  Maria Silva  ',
    customerPhone: '(11) 98888-7777',
    customerEmail: 'maria@example.com',
    startsAtUtc: '2025-01-10T12:00:00.000Z',
    notes: undefined,
  };

  it('aceita e normaliza entrada válida', () => {
    const r = createBookingInputSchema.parse(valid);
    expect(r.customerName).toBe('Maria Silva');
    expect(r.customerPhone).toBe('11988887777');
    expect(r.customerEmail).toBe('maria@example.com');
    expect(r.notes).toBeNull();
  });

  it('rejeita telefone curto', () => {
    expect(
      createBookingInputSchema.safeParse({ ...valid, customerPhone: '999' }).success,
    ).toBe(false);
  });

  it('rejeita startsAtUtc sem offset', () => {
    expect(
      createBookingInputSchema.safeParse({ ...valid, startsAtUtc: '2025-01-10T12:00:00' })
        .success,
    ).toBe(false);
  });

  it('rejeita id não-uuid', () => {
    expect(
      createBookingInputSchema.safeParse({ ...valid, serviceId: 'abc' }).success,
    ).toBe(false);
  });
});

describe('availabilityQuerySchema', () => {
  it('aceita query válida', () => {
    expect(
      availabilityQuerySchema.safeParse({
        serviceId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
        professionalId: null,
        date: '2025-01-10',
      }).success,
    ).toBe(true);
  });

  it('rejeita data malformada', () => {
    expect(
      availabilityQuerySchema.safeParse({
        serviceId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
        date: '10/01/2025',
      }).success,
    ).toBe(false);
  });
});

describe('bookingSettingsSchema', () => {
  it('aceita settings válidos', () => {
    expect(
      bookingSettingsSchema.safeParse({
        timezone: 'America/Sao_Paulo',
        slotGranularityMin: 30,
        minLeadTimeHours: 2,
        maxAdvanceDays: 60,
        bufferMin: 10,
        showPrices: true,
      }).success,
    ).toBe(true);
  });

  it('rejeita fuso inexistente', () => {
    expect(
      bookingSettingsSchema.safeParse({
        timezone: 'Marte/Olympus_Mons',
        slotGranularityMin: 30,
        minLeadTimeHours: 0,
        maxAdvanceDays: 30,
        bufferMin: 0,
        showPrices: false,
      }).success,
    ).toBe(false);
  });
});

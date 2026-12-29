import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseBookingRepo } from './repositories';

type Row = { id: string; status: string };

function makeFakeClient(initial: Row[]) {
  const rows = initial.map((r) => ({ ...r }));

  const client = {
    from(table: string) {
      if (table !== 'bookings') throw new Error(`Unexpected table: ${table}`);
      let patch: Partial<Row> = {};
      const predicates: Array<(r: Row) => boolean> = [];

      const builder = {
        update(values: Partial<Row>) {
          patch = values;
          return builder;
        },
        eq(col: keyof Row, val: string) {
          predicates.push((r) => r[col] === val);
          return builder;
        },
        in(col: keyof Row, vals: string[]) {
          predicates.push((r) => vals.includes(r[col]));
          return builder;
        },
        select(_cols: string) {
          const matched = rows.filter((r) => predicates.every((fn) => fn(r)));
          for (const row of matched) Object.assign(row, patch);
          return Promise.resolve({ data: matched.map((r) => ({ id: r.id })), error: null });
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;

  return { client, rows };
}

describe('SupabaseBookingRepo — transições atômicas de status', () => {
  it('confirma agendamento pending', async () => {
    const { client, rows } = makeFakeClient([{ id: 'b-1', status: 'pending' }]);
    await new SupabaseBookingRepo(client).confirmBooking('b-1');
    expect(rows[0]?.status).toBe('confirmed');
  });

  it('rejeita confirmação de cancelled', async () => {
    const { client, rows } = makeFakeClient([{ id: 'b-1', status: 'cancelled' }]);
    await expect(new SupabaseBookingRepo(client).confirmBooking('b-1')).rejects.toThrow();
    expect(rows[0]?.status).toBe('cancelled');
  });

  it('rejeita confirmação de completed', async () => {
    const { client, rows } = makeFakeClient([{ id: 'b-1', status: 'completed' }]);
    await expect(new SupabaseBookingRepo(client).confirmBooking('b-1')).rejects.toThrow();
    expect(rows[0]?.status).toBe('completed');
  });

  it('cancela agendamento pending', async () => {
    const { client, rows } = makeFakeClient([{ id: 'b-1', status: 'pending' }]);
    await new SupabaseBookingRepo(client).cancelBooking('b-1');
    expect(rows[0]?.status).toBe('cancelled');
  });

  it('cancela agendamento confirmed', async () => {
    const { client, rows } = makeFakeClient([{ id: 'b-1', status: 'confirmed' }]);
    await new SupabaseBookingRepo(client).cancelBooking('b-1');
    expect(rows[0]?.status).toBe('cancelled');
  });

  it('rejeita cancelamento repetido (cancelled)', async () => {
    const { client } = makeFakeClient([{ id: 'b-1', status: 'cancelled' }]);
    await expect(new SupabaseBookingRepo(client).cancelBooking('b-1')).rejects.toThrow();
  });

  it('rejeita cancelamento de completed', async () => {
    const { client, rows } = makeFakeClient([{ id: 'b-1', status: 'completed' }]);
    await expect(new SupabaseBookingRepo(client).cancelBooking('b-1')).rejects.toThrow();
    expect(rows[0]?.status).toBe('completed');
  });

  it('rejeita IDs inexistentes em confirmBooking e cancelBooking', async () => {
    const { client } = makeFakeClient([]);
    const repo = new SupabaseBookingRepo(client);
    await expect(repo.confirmBooking('00000000-0000-4000-8000-000000000000')).rejects.toThrow();
    await expect(repo.cancelBooking('00000000-0000-4000-8000-000000000000')).rejects.toThrow();
  });
});

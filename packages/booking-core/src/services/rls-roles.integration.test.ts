/**
 * Testes reais de RLS por papel (anon, authenticated comum, authenticated admin)
 * contra PostgreSQL 16 com as migrations 0001..0007 aplicadas.
 *
 * Nota arquitetural: o sistema é single-tenant por projeto Supabase (cada cliente
 * possui seu próprio banco). O isolamento testado aqui é o de autorização dentro
 * de cada instalação (`public.is_admin()` + RLS).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';

const dbUrl = process.env.TEST_DATABASE_URL;
const describeIntegration = dbUrl ? describe : describe.skip;

describeIntegration('RLS por papel — 0001..0007 (PostgreSQL real)', () => {
  let pool: Pool;
  let activeServiceId: string;
  let inactiveServiceId: string;
  let bookingId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: dbUrl });

    const sActive = await pool.query<{ id: string }>(
      `insert into public.services (name, duration_min, price_cents, active)
       values ('Corte Teste', 30, 5000, true) returning id`,
    );
    activeServiceId = sActive.rows[0]!.id;

    const sInactive = await pool.query<{ id: string }>(
      `insert into public.services (name, duration_min, price_cents, active)
       values ('Servico Inativo', 30, 5000, false) returning id`,
    );
    inactiveServiceId = sInactive.rows[0]!.id;

    const b = await pool.query<{ id: string }>(
      `insert into public.bookings (service_id, customer_name, customer_phone, starts_at, ends_at, status)
       values ($1, 'Cliente Teste', '11999999999', '2027-01-10T12:00:00Z', '2027-01-10T12:30:00Z', 'pending')
       returning id`,
      [activeServiceId],
    );
    bookingId = b.rows[0]!.id;
  });

  afterAll(async () => {
    if (bookingId) await pool.query(`delete from public.bookings where id = $1`, [bookingId]);
    if (activeServiceId) await pool.query(`delete from public.services where id = $1`, [activeServiceId]);
    if (inactiveServiceId) await pool.query(`delete from public.services where id = $1`, [inactiveServiceId]);
    await pool.end();
  });

  async function withRole<T>(
    role: 'anon' | 'authenticated',
    claims: Record<string, unknown> | null,
    fn: (client: import('pg').PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL ROLE ${role}`);
      if (claims) {
        await client.query(`SELECT set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      } else {
        await client.query(`SELECT set_config('request.jwt.claims', '', true)`);
      }
      return await fn(client);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  }

  it('anon lê apenas serviços ativos e não vê serviços inativos', async () => {
    const ids = await withRole('anon', null, async (c) => {
      const r = await c.query<{ id: string }>(`select id from public.services`);
      return r.rows.map((x) => x.id);
    });
    expect(ids).toContain(activeServiceId);
    expect(ids).not.toContain(inactiveServiceId);
  });

  it('anon não vê agendamentos (PII)', async () => {
    const rows = await withRole('anon', null, async (c) => {
      const r = await c.query(`select id from public.bookings`);
      return r.rows;
    });
    expect(rows).toHaveLength(0);
  });

  it('anon é bloqueado ao inserir em services e bookings', async () => {
    await withRole('anon', null, async (c) => {
      await expect(
        c.query(`insert into public.services (name, duration_min, price_cents) values ('Hack', 30, 0)`),
      ).rejects.toThrow(/row-level security policy/i);
    });
    await withRole('anon', null, async (c) => {
      await expect(
        c.query(
          `insert into public.bookings (service_id, customer_name, customer_phone, starts_at, ends_at)
           values ($1, 'Hack', '11999999999', '2027-01-11T12:00:00Z', '2027-01-11T12:30:00Z')`,
          [activeServiceId],
        ),
      ).rejects.toThrow(/row-level security policy/i);
    });
  });

  it('authenticated sem role admin não lê bookings nem modifica services', async () => {
    const userClaims = { sub: 'user-1', role: 'authenticated', app_metadata: { role: 'user' } };

    const bookings = await withRole('authenticated', userClaims, async (c) => {
      const r = await c.query(`select id from public.bookings`);
      return r.rows;
    });
    expect(bookings).toHaveLength(0);

    await withRole('authenticated', userClaims, async (c) => {
      await expect(
        c.query(`insert into public.services (name, duration_min, price_cents) values ('Hack', 30, 0)`),
      ).rejects.toThrow(/row-level security policy/i);
    });

    const updated = await withRole('authenticated', userClaims, async (c) => {
      const r = await c.query(`update public.services set name = 'Tampered' where id = $1`, [activeServiceId]);
      return r.rowCount;
    });
    expect(updated).toBe(0);
  });

  it('authenticated com app_metadata.role = admin lê bookings e gerencia services', async () => {
    const adminClaims = { sub: 'admin-1', role: 'authenticated', app_metadata: { role: 'admin' } };

    const bookings = await withRole('authenticated', adminClaims, async (c) => {
      const r = await c.query<{ id: string }>(`select id from public.bookings where id = $1`, [bookingId]);
      return r.rows;
    });
    expect(bookings).toHaveLength(1);

    const inserted = await withRole('authenticated', adminClaims, async (c) => {
      const r = await c.query<{ id: string }>(
        `insert into public.services (name, duration_min, price_cents) values ('Admin Service', 45, 8000) returning id`,
      );
      return r.rows[0]?.id;
    });
    expect(inserted).toBeTruthy();
  });

  it('audit_log continua bloqueado para authenticated mesmo com role admin', async () => {
    const adminClaims = { sub: 'admin-1', role: 'authenticated', app_metadata: { role: 'admin' } };
    const rows = await withRole('authenticated', adminClaims, async (c) => {
      const r = await c.query(`select id from public.audit_log`);
      return r.rows;
    });
    expect(rows).toHaveLength(0);
  });
});

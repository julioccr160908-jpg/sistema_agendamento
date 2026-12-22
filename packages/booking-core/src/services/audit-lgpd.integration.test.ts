/**
 * Testes de integração PostgreSQL para a migration 0003_audit_and_lgpd.sql.
 *
 * Executado apenas quando `TEST_DATABASE_URL` está definida (ex.: PostgreSQL local via Docker),
 * para nunca tocar em bancos remotos de produção.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';

const dbUrl = process.env.TEST_DATABASE_URL;
const describeIntegration = dbUrl ? describe : describe.skip;

describeIntegration('Integração PostgreSQL — 0003_audit_and_lgpd.sql', () => {
  let pool: Pool;
  let insertedId: string;

  beforeAll(() => {
    pool = new Pool({ connectionString: dbUrl });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('permite INSERT na audit_log', async () => {
    const res = await pool.query<{ id: string; actor: string; action: string }>(
      `insert into public.audit_log (actor, action, entity, payload)
       values ($1, $2, $3, $4)
       returning id, actor, action`,
      ['test-admin-id', 'create', 'service', JSON.stringify({ ok: true })],
    );
    expect(res.rows[0]?.id).toBeTruthy();
    expect(res.rows[0]?.actor).toBe('test-admin-id');
    insertedId = res.rows[0]!.id;
  });

  it('bloqueia UPDATE na audit_log via trigger audit_log_immutable', async () => {
    await expect(
      pool.query(`update public.audit_log set action = 'tampered' where id = $1`, [insertedId]),
    ).rejects.toThrow(/audit_log is append-only/);
  });

  it('bloqueia DELETE na audit_log via trigger audit_log_immutable', async () => {
    await expect(
      pool.query(`delete from public.audit_log where id = $1`, [insertedId]),
    ).rejects.toThrow(/audit_log is append-only/);
  });

  it('RLS bloqueia leitura e inserção para role anon na audit_log', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE anon');
      try {
        const selectRes = await client.query('select id from public.audit_log');
        expect(selectRes.rows).toHaveLength(0);
      } catch (err) {
        expect(err instanceof Error ? err.message : '').toMatch(/permission denied/i);
      }
      await client.query('ROLLBACK');

      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE anon');
      await expect(
        client.query(
          `insert into public.audit_log (actor, action, entity) values ('anon', 'hack', 'service')`,
        ),
      ).rejects.toThrow(/permission denied|row-level security policy/i);
      await client.query('ROLLBACK');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });

  it('migration 0003 adicionou anonymized_at em bookings', async () => {
    const res = await pool.query<{ column_name: string }>(
      `select column_name
         from information_schema.columns
        where table_schema = 'public'
          and table_name = 'bookings'
          and column_name = 'anonymized_at'`,
    );
    expect(res.rows).toHaveLength(1);
  });
});

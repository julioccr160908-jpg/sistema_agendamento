/**
 * Testes E2E de autenticação REAL contra Supabase Auth (GoTrue) + PostgREST + RLS.
 *
 * Semeia registros reais em `services`, `bookings` e `audit_log` usando `service_role`
 * exclusivamente no setup/teardown, evitando falsos positivos em tabelas vazias.
 *
 * Nota: `decodeJwtPayload` apenas decodifica os claims para inspeção; a verificação
 * criptográfica da assinatura do JWT é executada pelo GoTrue e pelo PostgREST.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_LOCAL_URL;
const anonKey = process.env.SUPABASE_LOCAL_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
const hasEnv = Boolean(url && anonKey && serviceRoleKey);

const describeE2E = hasEnv ? describe : describe.skip;

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('JWT inválido');
  const json = Buffer.from(parts[1]!, 'base64url').toString('utf8');
  return JSON.parse(json) as Record<string, unknown>;
}

describeE2E('Supabase Auth (GoTrue) E2E + RLS', () => {
  const adminApi: SupabaseClient = hasEnv
    ? createClient(url!, serviceRoleKey!, { auth: { persistSession: false } })
    : (null as unknown as SupabaseClient);

  const userEmail = `user-${Date.now()}@example.test`;
  const adminEmail = `admin-${Date.now()}@example.test`;
  const password = 'TestPassword!12345';

  let userId: string | undefined;
  let adminId: string | undefined;
  let serviceId: string | undefined;
  let bookingId: string | undefined;
  let auditLogId: string | undefined;

  beforeAll(async () => {
    const u = await adminApi.auth.admin.createUser({
      email: userEmail,
      password,
      email_confirm: true,
      app_metadata: { role: 'user' },
    });
    if (u.error) throw u.error;
    userId = u.data.user.id;

    const a = await adminApi.auth.admin.createUser({
      email: adminEmail,
      password,
      email_confirm: true,
      app_metadata: { role: 'admin' },
    });
    if (a.error) throw a.error;
    adminId = a.data.user.id;

    const s = await adminApi
      .from('services')
      .insert({ name: 'E2E Service', duration_min: 30, price_cents: 5000, active: true })
      .select('id')
      .single();
    if (s.error) throw s.error;
    serviceId = s.data.id;

    const b = await adminApi
      .from('bookings')
      .insert({
        service_id: serviceId,
        customer_name: 'Cliente E2E',
        customer_phone: '11999999999',
        starts_at: '2027-02-10T12:00:00Z',
        ends_at: '2027-02-10T12:30:00Z',
        status: 'pending',
      })
      .select('id')
      .single();
    if (b.error) throw b.error;
    bookingId = b.data.id;

    const al = await adminApi
      .from('audit_log')
      .insert({ actor: 'e2e-setup', action: 'seed', entity: 'booking', entity_id: bookingId })
      .select('id')
      .single();
    if (al.error) throw al.error;
    auditLogId = al.data.id;
  });

  afterAll(async () => {
    if (bookingId) await adminApi.from('bookings').delete().eq('id', bookingId);
    if (serviceId) await adminApi.from('services').delete().eq('id', serviceId);
    if (userId) await adminApi.auth.admin.deleteUser(userId);
    if (adminId) await adminApi.auth.admin.deleteUser(adminId);
  });

  it('usuário comum faz login, tem claims válidos, não consegue elevar papel e não vê dados privados', async () => {
    const client = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: userEmail, password });
    expect(error).toBeNull();
    const token = data.session?.access_token;
    expect(token).toBeTruthy();

    const claims = decodeJwtPayload(token!);
    expect(claims.sub).toBe(userId);
    expect(claims.role).toBe('authenticated');
    expect((claims.app_metadata as Record<string, unknown>)?.role).toBe('user');
    expect(typeof claims.iss).toBe('string');
    expect(Number(claims.exp)).toBeGreaterThan(Math.floor(Date.now() / 1000));

    // Tentativa de elevação via user_metadata não altera app_metadata
    const upd = await client.auth.updateUser({ data: { role: 'admin' } });
    expect(upd.error).toBeNull();
    expect(upd.data.user?.app_metadata?.role).toBe('user');

    // Registro semeado em bookings NÃO é visível para usuário comum
    const bookings = await client.from('bookings').select('id').eq('id', bookingId!);
    expect(bookings.data ?? []).toEqual([]);

    // Registro semeado em audit_log NÃO é visível para usuário comum
    const audit = await client.from('audit_log').select('id').eq('id', auditLogId!);
    expect(audit.data ?? []).toEqual([]);

    const insertService = await client
      .from('services')
      .insert({ name: 'Hack', duration_min: 30, price_cents: 0 });
    expect(insertService.error).toBeTruthy();

    await client.auth.signOut();
  });

  it('administrador faz login, tem app_metadata.role=admin, vê booking semeado e não vê audit_log', async () => {
    const client = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: adminEmail, password });
    expect(error).toBeNull();
    const token = data.session?.access_token;
    expect(token).toBeTruthy();

    const claims = decodeJwtPayload(token!);
    expect(claims.sub).toBe(adminId);
    expect(claims.role).toBe('authenticated');
    expect((claims.app_metadata as Record<string, unknown>)?.role).toBe('admin');
    expect(typeof claims.iss).toBe('string');
    expect(Number(claims.exp)).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const refreshed = await client.auth.refreshSession();
    expect(refreshed.error).toBeNull();
    expect(refreshed.data.session?.access_token).toBeTruthy();

    // Admin CONSEGUE ver o registro semeado em bookings
    const bookings = await client.from('bookings').select('id').eq('id', bookingId!);
    expect(bookings.error).toBeNull();
    expect(bookings.data).toEqual([{ id: bookingId }]);

    // audit_log continua bloqueado mesmo para admin (mesmo com registro semeado)
    const audit = await client.from('audit_log').select('id').eq('id', auditLogId!);
    expect(audit.data ?? []).toEqual([]);

    const signOut = await client.auth.signOut();
    expect(signOut.error).toBeNull();
  });
});

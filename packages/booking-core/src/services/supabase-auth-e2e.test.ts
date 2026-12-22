/**
 * Testes E2E de autenticação REAL contra Supabase Auth (GoTrue) + PostgREST + RLS.
 *
 * Executado apenas quando `SUPABASE_LOCAL_URL`, `SUPABASE_LOCAL_ANON_KEY` e
 * `SUPABASE_LOCAL_SERVICE_ROLE_KEY` estão definidos (ex.: workflow `supabase-auth-e2e.yml`
 * ou Supabase CLI local). Nunca aponte para produção.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_LOCAL_URL;
const anonKey = process.env.SUPABASE_LOCAL_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
const hasEnv = Boolean(url && anonKey && serviceRoleKey);

const describeE2E = hasEnv ? describe : describe.skip;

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
  });

  afterAll(async () => {
    if (serviceId) await adminApi.from('services').delete().eq('id', serviceId);
    if (userId) await adminApi.auth.admin.deleteUser(userId);
    if (adminId) await adminApi.auth.admin.deleteUser(adminId);
  });

  it('usuário comum faz login, não recebe role admin e não consegue se elevar via updateUser', async () => {
    const client = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: userEmail, password });
    expect(error).toBeNull();
    expect(data.session?.access_token).toBeTruthy();
    expect(data.user?.app_metadata?.role).toBe('user');

    // Tentativa de elevação via user_metadata não altera app_metadata
    const upd = await client.auth.updateUser({ data: { role: 'admin' } });
    expect(upd.error).toBeNull();
    expect(upd.data.user?.app_metadata?.role).toBe('user');

    // RLS continua bloqueando operações administrativas
    const bookings = await client.from('bookings').select('id');
    expect(bookings.data).toEqual([]);

    const insertService = await client
      .from('services')
      .insert({ name: 'Hack', duration_min: 30, price_cents: 0 });
    expect(insertService.error).toBeTruthy();

    await client.auth.signOut();
  });

  it('administrador faz login, recebe app_metadata.role=admin, faz refresh e acessa bookings', async () => {
    const client = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: adminEmail, password });
    expect(error).toBeNull();
    expect(data.user?.app_metadata?.role).toBe('admin');

    const refreshed = await client.auth.refreshSession();
    expect(refreshed.error).toBeNull();
    expect(refreshed.data.session?.access_token).toBeTruthy();

    const bookings = await client.from('bookings').select('id');
    expect(bookings.error).toBeNull();

    // audit_log continua bloqueado mesmo para admin
    const audit = await client.from('audit_log').select('id');
    expect(audit.data ?? []).toEqual([]);

    const signOut = await client.auth.signOut();
    expect(signOut.error).toBeNull();
  });
});

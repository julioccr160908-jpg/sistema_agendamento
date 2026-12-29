import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Opt-in explicit flag. Never runs against remote/production Supabase.
const enabled = process.env.SUPABASE_SEC01_E2E === '1';
const describeE2E = enabled ? describe : describe.skip;

describeE2E('SEC-01 — Proteção de email e phone em public.professionals', () => {
  let url: string;
  let anonKey: string;
  let serviceRoleKey: string;
  let nonAdminToken: string;
  let nonAdminUserId: string | undefined;
  let activeProId: string | undefined;
  let inactiveProId: string | undefined;

  const publicColumns = 'id, name, slug, bio, active, sort_order';
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const activeSlug = `sec01-active-${suffix}`;
  const inactiveSlug = `sec01-inactive-${suffix}`;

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

  function userClient(accessToken: string) {
    return createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  beforeAll(async () => {
    const rawUrl = process.env.SUPABASE_LOCAL_URL;
    const rawAnon = process.env.SUPABASE_LOCAL_ANON_KEY;
    const rawService = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
    if (!rawUrl || !rawAnon || !rawService) {
      throw new Error('Ambiente Supabase local descartável incompleto para SEC-01.');
    }

    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
      throw new Error('A suíte SEC-01 exige uma URL HTTP de Supabase local descartável.');
    }

    url = parsed.origin;
    anonKey = rawAnon;
    serviceRoleKey = rawService;

    const admin = adminClient();
    const { data: activeRow, error: activeErr } = await admin
      .from('professionals')
      .insert({
        name: 'Profissional Ativo SEC-01',
        slug: activeSlug,
        bio: 'Registro fictício para E2E',
        email: `active-${suffix}@example.invalid`,
        phone: '11999990001',
        active: true,
        sort_order: 1,
      })
      .select('id')
      .single();
    if (activeErr) throw activeErr;
    activeProId = activeRow.id;

    const { data: inactiveRow, error: inactiveErr } = await admin
      .from('professionals')
      .insert({
        name: 'Profissional Inativo SEC-01',
        slug: inactiveSlug,
        bio: 'Registro inativo fictício para E2E',
        email: `inactive-${suffix}@example.invalid`,
        phone: '11999990002',
        active: false,
        sort_order: 2,
      })
      .select('id')
      .single();
    if (inactiveErr) throw inactiveErr;
    inactiveProId = inactiveRow.id;

    const testEmail = `sec01-user-${suffix}@example.invalid`;
    const testPassword = `Sec01!${suffix}`;
    const { data: created, error: userErr } = await admin.auth.admin.createUser({
      email: testEmail,
      password: testPassword,
      email_confirm: true,
      app_metadata: { role: 'customer' },
    });
    if (userErr) throw userErr;
    nonAdminUserId = created.user.id;

    const { data: signInData, error: signInErr } = await anonClient().auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });
    if (signInErr || !signInData.session?.access_token) {
      throw signInErr ?? new Error('Falha ao obter sessão não-admin no ambiente local.');
    }
    nonAdminToken = signInData.session.access_token;
  });

  afterAll(async () => {
    const admin = adminClient();
    const ids = [activeProId, inactiveProId].filter((id): id is string => Boolean(id));
    if (ids.length > 0) {
      await admin.from('professionals').delete().in('id', ids);
    }
    if (nonAdminUserId) {
      await admin.auth.admin.deleteUser(nonAdminUserId);
    }
  });

  it('anon lê apenas as seis colunas públicas e somente profissionais ativos', async () => {
    const { data, error } = await anonClient()
      .from('professionals')
      .select(publicColumns)
      .in('slug', [activeSlug, inactiveSlug]);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0]?.slug).toBe(activeSlug);
    expect(data?.[0]).not.toHaveProperty('email');
    expect(data?.[0]).not.toHaveProperty('phone');
  });

  it.each(['email', 'phone', '*'])('anon é bloqueado ao consultar %s', async (cols) => {
    const { data, error } = await anonClient()
      .from('professionals')
      .select(cols)
      .eq('slug', activeSlug);
    expect(data).toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('authenticated sem admin lê apenas as seis colunas públicas e somente profissionais ativos', async () => {
    const { data, error } = await userClient(nonAdminToken)
      .from('professionals')
      .select(publicColumns)
      .in('slug', [activeSlug, inactiveSlug]);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0]?.slug).toBe(activeSlug);
    expect(data?.[0]).not.toHaveProperty('email');
    expect(data?.[0]).not.toHaveProperty('phone');
  });

  it.each(['email', 'phone', '*'])('authenticated sem admin é bloqueado ao consultar %s', async (cols) => {
    const { data, error } = await userClient(nonAdminToken)
      .from('professionals')
      .select(cols)
      .eq('slug', activeSlug);
    expect(data).toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('service_role mantém leitura completa de ativos e inativos', async () => {
    const { data, error } = await adminClient()
      .from('professionals')
      .select('id, slug, email, phone, active')
      .in('slug', [activeSlug, inactiveSlug]);
    expect(error).toBeNull();
    expect(data).toHaveLength(2);
    expect(data?.every((row) => Boolean(row.email && row.phone))).toBe(true);
  });
});

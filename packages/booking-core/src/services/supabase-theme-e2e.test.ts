import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ThemeSettings } from '../domain/types';
import { SupabaseBookingRepo } from '../supabase/repositories';

// Opt in explicitly. The workflow must fail if its real services are missing.
const enabled = process.env.SUPABASE_THEME_E2E === '1';
const describeE2E = enabled ? describe : describe.skip;

const baseline = {
  primaryColor: '#123456',
  secondaryColor: '#234567',
  accentColor: '#345678',
  backgroundColor: '#fafafa',
  foregroundColor: '#171717',
  surfaceColor: '#ffffff',
  themeMode: 'light',
} as const;

describeE2E('Persistência de temas via Supabase local e PostgREST', () => {
  let url: string;
  let key: string;
  let original: ThemeSettings | undefined;

  function client() {
    return createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  function repo() {
    return new SupabaseBookingRepo(client());
  }

  beforeAll(async () => {
    const rawUrl = process.env.SUPABASE_LOCAL_URL;
    const rawKey = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
    if (!rawUrl || !rawKey) throw new Error('Ambiente Supabase local de teste incompleto.');
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
      throw new Error('A suíte exige uma URL HTTP de Supabase local descartável.');
    }
    url = parsed.origin;
    key = rawKey;
    const health = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } });
    if (!health.ok) throw new Error(`GoTrue local indisponível (HTTP ${health.status}).`);
    const settings = await repo().findAllSettings();
    if (!settings) throw new Error('Registro settings id=1 ausente no ambiente preparado.');
    const site = settings.site;
    original = {
      primaryColor: site.primaryColor,
      secondaryColor: site.secondaryColor,
      accentColor: site.accentColor,
      backgroundColor: site.backgroundColor,
      foregroundColor: site.foregroundColor,
      surfaceColor: site.surfaceColor,
      themeMode: site.themeMode,
    };
  });

  beforeEach(async () => {
    await repo().updateSiteSettings(baseline);
  });

  afterAll(async () => {
    if (original) {
      await repo().updateSiteSettings({ ...original, themeMode: original.themeMode ?? 'light' });
    }
  });

  it('lê a configuração completa e a mantém em um novo cliente', async () => {
    expect((await repo().findAllSettings())?.site).toMatchObject(baseline);
    expect((await repo().findAllSettings())?.site).toMatchObject(baseline);
  });

  it.each([
    { primaryColor: '#abcdef' },
    { accentColor: '#aabbcc' },
    { themeMode: 'dark' as const },
  ])('persiste a alteração parcial %o sem modificar os demais campos', async (change) => {
    const before = (await repo().findAllSettings())?.site;
    expect(before).toBeTruthy();
    const expected = { ...before, ...change };
    expect(await repo().updateSiteSettings(change)).toEqual(expected);
    expect((await repo().findAllSettings())?.site).toEqual(expected);
  });

  it('grava múltiplos campos e os lê em uma nova conexão', async () => {
    const change = {
      primaryColor: '#abcdef', secondaryColor: '#112233', accentColor: '#445566',
      backgroundColor: '#020617', foregroundColor: '#f8fafc', surfaceColor: '#0f172a',
      themeMode: 'dark' as const,
    };
    expect(await repo().updateSiteSettings(change)).toMatchObject(change);
    expect((await repo().findAllSettings())?.site).toMatchObject(change);
  });

  it('persiste NULL nas seis cores e retorna ao modo claro', async () => {
    const defaults = {
      primaryColor: null, secondaryColor: null, accentColor: null, backgroundColor: null,
      foregroundColor: null, surfaceColor: null, themeMode: 'light' as const,
    };
    await repo().updateSiteSettings({ themeMode: 'dark' });
    expect(await repo().updateSiteSettings(defaults)).toMatchObject(defaults);
    expect((await repo().findAllSettings())?.site).toMatchObject(defaults);
  });

  it('recebe a rejeição da constraint de cor da migration 0008', async () => {
    const result = await client().from('settings').update({ accent_color: 'invalid-color' }).eq('id', 1);
    expect(result.error?.code).toBe('23514');
    expect((await repo().findAllSettings())?.site.accentColor).toBe(baseline.accentColor);
  });

  it('trata o registro inexistente e repõe a linha descartável ao terminar', async () => {
    const db = client();
    const row = await db.from('settings').select('*').eq('id', 1).single();
    if (row.error) throw row.error;
    const removed = await db.from('settings').delete().eq('id', 1);
    if (removed.error) throw removed.error;
    try {
      expect(await repo().findAllSettings()).toBeNull();
      await expect(repo().updateSiteSettings({ primaryColor: '#abcdef' }))
        .rejects.toThrow('Linha de configurações id=1 não encontrada');
    } finally {
      const restored = await db.from('settings').insert(row.data);
      if (restored.error) throw restored.error;
    }
  });
});

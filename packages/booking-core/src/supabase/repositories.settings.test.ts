import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseBookingRepo } from './repositories';

function settingsRow(overrides: Record<string, unknown> = {}) {
  return {
    timezone: 'America/Sao_Paulo',
    slot_granularity_min: 30,
    min_lead_time_hours: 1,
    max_advance_days: 60,
    buffer_min: 0,
    show_prices: true,
    company_name: 'Empresa Exemplo',
    contact_phone: null,
    contact_email: null,
    address: null,
    maps_url: null,
    primary_color: '#112233',
    secondary_color: '#223344',
    accent_color: '#334455',
    background_color: '#fafafa',
    foreground_color: '#171717',
    surface_color: '#ffffff',
    logo_url: null,
    theme_mode: 'light',
    ...overrides,
  };
}

function makeQuery(
  response: { data: unknown; error: { message: string; code?: string } | null },
  capture: { update?: Record<string, unknown>; selects: string[] },
) {
  const query: Record<string, any> = {};
  query.select = vi.fn((columns: string) => {
    capture.selects.push(columns);
    return query;
  });
  query.limit = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.update = vi.fn((updates: Record<string, unknown>) => {
    capture.update = updates;
    return query;
  });
  query.maybeSingle = vi.fn(async () => response);
  query.single = vi.fn(async () => response);
  return query;
}

function makeRepo(
  responses: Array<{ data: unknown; error: { message: string; code?: string } | null }>,
) {
  const capture: { update?: Record<string, unknown>; selects: string[] } = { selects: [] };
  const from = vi.fn(() => makeQuery(responses.shift()!, capture));
  const client = { from } as unknown as SupabaseClient;
  return { repo: new SupabaseBookingRepo(client), capture, from };
}

describe('SupabaseBookingRepo — persistência de tema', () => {
  it('lê todos os campos de tema no schema atualizado', async () => {
    const { repo, capture } = makeRepo([{ data: settingsRow(), error: null }]);
    const result = await repo.findAllSettings();

    expect(result?.site).toMatchObject({
      primaryColor: '#112233',
      secondaryColor: '#223344',
      accentColor: '#334455',
      backgroundColor: '#fafafa',
      foregroundColor: '#171717',
      surfaceColor: '#ffffff',
      themeMode: 'light',
    });
    expect(capture.selects[0]).toContain('accent_color');
    expect(capture.selects[0]).toContain('surface_color');
  });

  it('faz fallback em instalação sem 0008 e mantém campos ausentes nulos', async () => {
    const { repo, capture } = makeRepo([
      { data: null, error: { message: "Could not find the 'accent_color' column of 'settings' in the schema cache", code: 'PGRST204' } },
      { data: settingsRow({ accent_color: undefined, background_color: undefined, foreground_color: undefined, surface_color: undefined }), error: null },
    ]);
    const result = await repo.findAllSettings();

    expect(result?.site.secondaryColor).toBe('#223344');
    expect(result?.site.themeMode).toBe('light');
    expect(result?.site.accentColor).toBeNull();
    expect(result?.site.backgroundColor).toBeNull();
    expect(capture.selects).toHaveLength(2);
    expect(capture.selects[1]).not.toContain('accent_color');
  });

  it('grava e confirma todos os campos de tema na resposta atômica do UPDATE', async () => {
    const expected = settingsRow({
      primary_color: '#aabbcc',
      secondary_color: '#112233',
      accent_color: '#223344',
      background_color: '#fefefe',
      foreground_color: '#101010',
      surface_color: '#eeeeee',
      theme_mode: 'dark',
    });
    const { repo, capture, from } = makeRepo([{ data: expected, error: null }]);

    const result = await repo.updateSiteSettings({
      primaryColor: '#AbC',
      secondaryColor: '#112233',
      accentColor: '#223344',
      backgroundColor: '#fefefe',
      foregroundColor: '#101010',
      surfaceColor: '#eeeeee',
      themeMode: 'dark',
    });

    expect(capture.update).toEqual({
      primary_color: '#aabbcc',
      secondary_color: '#112233',
      accent_color: '#223344',
      background_color: '#fefefe',
      foreground_color: '#101010',
      surface_color: '#eeeeee',
      theme_mode: 'dark',
    });
    expect(result.accentColor).toBe('#223344');
    expect(result.themeMode).toBe('dark');
    expect(from).toHaveBeenCalledTimes(1);
    expect(capture.selects[0]).toContain('surface_color');
  });

  it('faz atualização parcial sem enviar nem sobrescrever as outras cores', async () => {
    const existing = settingsRow({ primary_color: '#abcdef' });
    const { repo, capture } = makeRepo([{ data: existing, error: null }]);
    const result = await repo.updateSiteSettings({ primaryColor: '#ABCDEF' });

    expect(capture.update).toEqual({ primary_color: '#abcdef' });
    expect(result.secondaryColor).toBe('#223344');
    expect(result.accentColor).toBe('#334455');
  });

  it('rejeita cor inválida antes de enviar qualquer query ao Supabase', async () => {
    const { repo, from } = makeRepo([]);
    await expect(
      repo.updateSiteSettings({ accentColor: 'url(https://example.test)' as never }),
    ).rejects.toThrow();
    expect(from).not.toHaveBeenCalled();
  });

  it('mantém o envio legado dos campos de contato sem validar ou transformar esses valores no repositório', async () => {
    const { repo, capture } = makeRepo([{ data: settingsRow(), error: null }]);
    await repo.updateSiteSettings({
      companyName: ' Empresa ',
      contactPhone: ' telefone ',
      contactEmail: 'email-legado',
      address: ' endereço ',
      mapsUrl: '',
      logoUrl: 'logo-legado',
      primaryColor: '#112233',
    });
    expect(capture.update).toEqual({
      company_name: ' Empresa ',
      contact_phone: ' telefone ',
      contact_email: 'email-legado',
      address: ' endereço ',
      maps_url: null,
      logo_url: 'logo-legado',
      primary_color: '#112233',
    });
  });

  it('aceita representações hexadecimais equivalentes na confirmação', async () => {
    const { repo } = makeRepo([{ data: settingsRow({ primary_color: '#AbC' }), error: null }]);
    await expect(repo.updateSiteSettings({ primaryColor: '#aabbcc' })).resolves.toMatchObject({
      primaryColor: '#AbC',
    });
  });

  it('detecta divergências reais de cor e modo após a gravação', async () => {
    const color = makeRepo([{ data: settingsRow({ accent_color: '#445566' }), error: null }]);
    await expect(color.repo.updateSiteSettings({ accentColor: '#abcdef' })).rejects.toThrow(/accentColor/);
    const mode = makeRepo([{ data: settingsRow({ theme_mode: 'light' }), error: null }]);
    await expect(mode.repo.updateSiteSettings({ themeMode: 'dark' })).rejects.toThrow(/themeMode/);
  });

  it('confirma NULL de cor sem aceitar uma cor existente como equivalente', async () => {
    const cleared = makeRepo([{ data: settingsRow({ surface_color: null }), error: null }]);
    await expect(cleared.repo.updateSiteSettings({ surfaceColor: null }))
      .resolves.toMatchObject({ surfaceColor: null });
    const unchanged = makeRepo([{ data: settingsRow(), error: null }]);
    await expect(unchanged.repo.updateSiteSettings({ surfaceColor: null })).rejects.toThrow(/surfaceColor/);
  });

  it('usa a projeção core legada quando as duas projeções de aparência estão ausentes', async () => {
    const missing = { data: null, error: { message: 'column does not exist', code: 'PGRST204' } };
    const { repo, capture } = makeRepo([
      missing, missing,
      { data: { company_name: 'Empresa Exemplo', contact_phone: null, contact_email: null, address: null }, error: null },
    ]);
    const result = await repo.findAllSettings();
    expect(result?.site.primaryColor).toBeNull();
    expect(result?.site.themeMode).toBeNull();
    expect(capture.selects).toHaveLength(3);
    expect(capture.selects[2]).not.toContain('primary_color');
  });

  it('não retorna sucesso se uma configuração solicitada não estiver disponível no schema', async () => {
    const { repo } = makeRepo([
      { data: null, error: { message: "Could not find the 'accent_color' column of 'settings' in the schema cache", code: 'PGRST204' } },
    ]);
    await expect(repo.updateSiteSettings({ accentColor: '#aabbcc' })).rejects.toThrow(/accent_color|accentColor/i);
  });

  it('mantém compatibilidade sem 0008 quando a atualização só usa campos existentes', async () => {
    const legacy = settingsRow({ primary_color: '#abcdef', accent_color: undefined, background_color: undefined, foreground_color: undefined, surface_color: undefined });
    const { repo, capture, from } = makeRepo([
      { data: null, error: { message: "Could not find the 'accent_color' column of 'settings' in the schema cache", code: 'PGRST204' } },
      { data: legacy, error: null },
    ]);
    const result = await repo.updateSiteSettings({ primaryColor: '#ABCDEF' });
    expect(result.primaryColor).toBe('#abcdef');
    expect(result.accentColor).toBeNull();
    expect(from).toHaveBeenCalledTimes(2);
    expect(capture.selects[1]).not.toContain('accent_color');
  });

  it('propaga erros reais de gravação sem tentar confirmar por outra consulta', async () => {
    const { repo, from } = makeRepo([
      { data: null, error: { message: 'permission denied by row-level security policy', code: '42501' } },
    ]);
    await expect(repo.updateSiteSettings({ companyName: 'Nova empresa' })).rejects.toMatchObject({ code: '42501' });
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('falha se o singleton não existir', async () => {
    const { repo } = makeRepo([{ data: null, error: null }]);
    await expect(repo.updateSiteSettings({ companyName: 'Nova empresa' })).rejects.toThrow(/id=1/);
  });
});

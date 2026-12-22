import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sanitizeRedirectPath } from '../auth-utils';

const mockGetUser = vi.fn();
const mockGetAdminClient = vi.fn();

vi.mock('next/headers', () => ({
  cookies: () => ({
    getAll: () => [],
  }),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
  }),
}));

vi.mock('@/lib/supabase/public', () => ({
  getAdminClient: () => mockGetAdminClient(),
}));

vi.mock('@/lib/supabase/auth', async () => {
  return await import('../supabase/auth');
});

describe('sanitizeRedirectPath (Open Redirect)', () => {
  it('permite caminhos internos válidos', () => {
    expect(sanitizeRedirectPath('/painel')).toBe('/painel');
    expect(sanitizeRedirectPath('/painel/agendamentos')).toBe('/painel/agendamentos');
  });

  it('bloqueia URLs externas e protocol-relative', () => {
    expect(sanitizeRedirectPath('https://site-malicioso.com')).toBe('/painel');
    expect(sanitizeRedirectPath('http://site-malicioso.com')).toBe('/painel');
    expect(sanitizeRedirectPath('//site-malicioso.com')).toBe('/painel');
    expect(sanitizeRedirectPath('/\\site-malicioso.com')).toBe('/painel');
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/painel');
  });

  it('retorna fallback quando vazio ou nulo', () => {
    expect(sanitizeRedirectPath(null)).toBe('/painel');
    expect(sanitizeRedirectPath('')).toBe('/painel');
  });
});

describe('requireAdminUser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    delete process.env.ADMIN_EMAILS;
  });

  it('lança UnauthorizedError quando não há usuário autenticado', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const { requireAdminUser, UnauthorizedError } = await import('../supabase/auth');
    await expect(requireAdminUser()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('bloqueia usuário autenticado sem role admin', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'user-2', email: 'cliente@example.com', app_metadata: { role: 'user' } } },
      error: null,
    });
    const { requireAdminUser, UnauthorizedError } = await import('../supabase/auth');
    await expect(requireAdminUser()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('permite usuário com app_metadata.role === admin', async () => {
    const fakeUser = { id: 'user-1', email: 'admin@example.com', app_metadata: { role: 'admin' } };
    mockGetUser.mockResolvedValue({ data: { user: fakeUser }, error: null });
    const { requireAdminUser } = await import('../supabase/auth');
    await expect(requireAdminUser()).resolves.toEqual(fakeUser);
  });

  it('permite usuário listado em ADMIN_EMAILS quando role não está definido', async () => {
    process.env.ADMIN_EMAILS = 'dono@example.com';
    const fakeUser = { id: 'user-3', email: 'dono@example.com', app_metadata: {} };
    mockGetUser.mockResolvedValue({ data: { user: fakeUser }, error: null });
    const { requireAdminUser } = await import('../supabase/auth');
    await expect(requireAdminUser()).resolves.toEqual(fakeUser);
  });
});

describe('Server Actions do painel (autorização)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  });

  it('bloqueia chamadas sem autenticação antes de acessar getAdminClient', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const { listAllServicesAction, createServiceAction, listAllBookingsAction } = await import(
      '../../app/painel/actions'
    );

    const r1 = await listAllServicesAction();
    const r2 = await createServiceAction({
      name: 'Teste',
      description: null,
      durationMin: 30,
      priceCents: 5000,
      active: true,
      sortOrder: 0,
    });
    const r3 = await listAllBookingsAction();

    expect(r1).toEqual({ ok: false, error: 'Não autenticado' });
    expect(r2.ok).toBe(false);
    expect(r3).toEqual({ ok: false, error: 'Não autenticado' });
    expect(mockGetAdminClient).not.toHaveBeenCalled();
  });
});

/**
 * Verificação de autenticação e autorização administrativa no servidor.
 * Exige JWT válido E papel administrativo (`app_metadata.role === 'admin'` ou `ADMIN_EMAILS`).
 */
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

export class UnauthorizedError extends Error {
  readonly code = 'UNAUTHORIZED';
  constructor(message = 'Não autenticado') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

function isAdminAllowed(email: string | null | undefined, appMetadata: unknown): boolean {
  const role =
    appMetadata && typeof appMetadata === 'object' && 'role' in appMetadata
      ? (appMetadata as { role?: unknown }).role
      : undefined;
  if (role === 'admin') return true;

  const allowlist = process.env.ADMIN_EMAILS
    ?.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowlist && allowlist.length > 0 && email) {
    return allowlist.includes(email.toLowerCase());
  }
  return false;
}

export async function requireAdminUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new UnauthorizedError('Autenticação indisponível');
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  if (typeof supabase.auth.getClaims === 'function') {
    const { data, error } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    const email = typeof data?.claims?.email === 'string' ? data.claims.email : null;
    if (error || typeof userId !== 'string' || !userId) {
      throw new UnauthorizedError('Não autenticado');
    }
    if (!isAdminAllowed(email, data.claims.app_metadata)) {
      throw new UnauthorizedError('Acesso restrito a administradores');
    }
    return { id: userId, email };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new UnauthorizedError('Não autenticado');
  }
  if (!isAdminAllowed(data.user.email, data.user.app_metadata)) {
    throw new UnauthorizedError('Acesso restrito a administradores');
  }

  return data.user;
}

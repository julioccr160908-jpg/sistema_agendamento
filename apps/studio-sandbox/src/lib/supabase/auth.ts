/**
 * Verificação de autenticação administrativa no servidor.
 * Usa getClaims(), que verifica a assinatura do JWT. Com chaves assimétricas
 * a validação é local; o SDK usa getUser() como fallback para chaves simétricas.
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

export async function requireAdminUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new UnauthorizedError('Autenticação indisponível');
  }

  const cookieStore = cookies();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  // O fallback mantém compatibilidade com clientes mockados/legados; o SDK
  // atual sempre oferece getClaims() e faz fallback remoto quando necessário.
  if (typeof supabase.auth.getClaims === 'function') {
    const { data, error } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (error || typeof userId !== 'string' || !userId) {
      throw new UnauthorizedError('Não autenticado');
    }
    return { id: userId, email: typeof data.claims.email === 'string' ? data.claims.email : null };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new UnauthorizedError('Não autenticado');
  }

  return data.user;
}

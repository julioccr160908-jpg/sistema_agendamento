/**
 * Clients Supabase da instalação.
 * - publicClient (anon): seguro para o navegador / Server Components de leitura.
 * - adminClient (service_role): SOMENTE em Server Actions / Route Handlers.
 * O Core recebe um destes clients por injeção — nunca cria o seu próprio.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey) {
  // Falha explícita em runtime (build sem env é permitido p/ CI).
  console.warn(
    '[supabase] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY não configuradas.',
  );
}

export const publicClient =
  url && anonKey
    ? createClient(url, anonKey, { auth: { persistSession: false } })
    : null;

/** Uso restrito a servidor. Nunca importar de Componentes Client. */
export function getAdminClient() {
  if (!url || !serviceRoleKey) {
    throw new Error(
      '[supabase] SUPABASE_SERVICE_ROLE_KEY ausente — operações administrativas indisponíveis.',
    );
  }
  return createClient(url, serviceRoleKey, { auth: { persistSession: false } });
}

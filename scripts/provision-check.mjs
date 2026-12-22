#!/usr/bin/env node
/**
 * Script de pré-voo (preflight) para provisionamento de instalação.
 * Verifica variáveis de ambiente obrigatórias sem expor segredos.
 */

const REQUIRED_ENVS = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

const missing = REQUIRED_ENVS.filter((key) => !process.env[key]?.trim());

if (missing.length > 0) {
  console.error('[PROVISION_CHECK] Variáveis ausentes:', missing.join(', '));
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^https:\/\/.+\.supabase\.co$/i.test(url)) {
  console.warn('[PROVISION_CHECK] Aviso: NEXT_PUBLIC_SUPABASE_URL não segue o padrão *.supabase.co');
}

console.log('[PROVISION_CHECK] OK — Variáveis mínimas configuradas.');

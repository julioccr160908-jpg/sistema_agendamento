#!/usr/bin/env node
/**
 * Script de pré-voo (preflight) para provisionamento de instalação.
 * Valida variáveis de ambiente obrigatórias, project_ref e conectividade
 * básica de health sem expor segredos ou realizar escritas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED_ENVS = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

export const DEFAULT_ENV_FILE = 'apps/studio-sandbox/.env.local';

/** Carrega arquivo KEY=VALUE sem sobrescrever variáveis já definidas no ambiente. */
export function loadEnvFile(filePath, env = process.env) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (env[key] === undefined || env[key] === '') {
      env[key] = value;
    }
  }
  return true;
}

/** Extrai project_ref de URLs no padrão https://<project_ref>.supabase.co. */
export function extractProjectRef(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const match = parsed.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
  return match ? match[1] : null;
}

/**
 * Executa validações de pré-voo sem imprimir valores secretos.
 * Retorna `{ ok, errors, warnings, projectRef }`.
 */
export async function runProvisionCheck({
  env = process.env,
  envFile,
  checkHealth = true,
  fetchImpl = globalThis.fetch,
} = {}) {
  const targetEnvFile = envFile ?? DEFAULT_ENV_FILE;
  if (fs.existsSync(targetEnvFile)) {
    loadEnvFile(targetEnvFile, env);
  }

  const errors = [];
  const warnings = [];

  const missing = REQUIRED_ENVS.filter((key) => !env[key]?.trim());
  if (missing.length > 0) {
    errors.push(`Variáveis ausentes: ${missing.join(', ')}`);
    return { ok: false, errors, warnings, projectRef: null };
  }

  const rawUrl = env.NEXT_PUBLIC_SUPABASE_URL.trim();
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    errors.push('NEXT_PUBLIC_SUPABASE_URL não é uma URL válida.');
    return { ok: false, errors, warnings, projectRef: null };
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    errors.push('NEXT_PUBLIC_SUPABASE_URL deve usar protocolo http ou https.');
    return { ok: false, errors, warnings, projectRef: null };
  }

  const projectRef = extractProjectRef(rawUrl);
  if (!projectRef) {
    warnings.push('NEXT_PUBLIC_SUPABASE_URL não segue o padrão *.supabase.co.');
  }

  const expectedRef = env.EXPECTED_PROJECT_REF?.trim();
  if (expectedRef) {
    if (!projectRef || projectRef !== expectedRef) {
      errors.push(
        `project_ref divergente: esperado "${expectedRef}", obtido "${projectRef ?? 'desconhecido'}".`,
      );
      return { ok: false, errors, warnings, projectRef };
    }
  }

  if (checkHealth && typeof fetchImpl === 'function') {
    try {
      const healthUrl = `${parsedUrl.origin}/auth/v1/health`;
      const res = await fetchImpl(healthUrl, {
        method: 'GET',
        headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim() },
      });
      if (!res.ok) {
        errors.push(`Falha de conectividade no health do Supabase (HTTP ${res.status}).`);
        return { ok: false, errors, warnings, projectRef };
      }
    } catch {
      errors.push('Falha de rede ao consultar o endpoint de health do Supabase.');
      return { ok: false, errors, warnings, projectRef };
    }
  }

  return { ok: true, errors, warnings, projectRef };
}

function parseArgs(argv) {
  let envFile;
  let checkHealth = true;
  for (const arg of argv) {
    if (arg.startsWith('--env-file=')) {
      envFile = arg.slice('--env-file='.length);
    } else if (arg === '--no-health') {
      checkHealth = false;
    }
  }
  return { envFile, checkHealth };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const { envFile, checkHealth } = parseArgs(process.argv.slice(2));
  const result = await runProvisionCheck({ envFile, checkHealth });
  for (const warning of result.warnings) {
    console.warn(`[PROVISION_CHECK] Aviso: ${warning}`);
  }
  if (!result.ok) {
    for (const error of result.errors) {
      console.error(`[PROVISION_CHECK] Erro: ${error}`);
    }
    process.exit(1);
  }
  const refLabel = result.projectRef ? ` (project_ref=${result.projectRef})` : '';
  console.log(`[PROVISION_CHECK] OK — Variáveis mínimas configuradas${refLabel}.`);
}

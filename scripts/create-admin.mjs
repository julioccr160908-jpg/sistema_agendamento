#!/usr/bin/env node
/**
 * Script seguro para criação do primeiro administrador em uma instalação independente.
 * - Reutiliza utilitários de scripts/provision-check.mjs (sem executar seu fluxo CLI).
 * - Exige confirmação explícita do project_ref antes de qualquer escrita.
 * - Nunca aceita senha ou SUPABASE_SERVICE_ROLE_KEY em argumentos CLI.
 * - Nunca promove, altera senha ou modifica usuários já cadastrados.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_ENV_FILE, extractProjectRef, loadEnvFile, REQUIRED_ENVS } from './provision-check.mjs';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim()) && email.trim().length <= 200;
}

function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 8;
}

function isAlreadyExistsError(error) {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    msg.includes('already been registered') ||
    msg.includes('already registered') ||
    msg.includes('already exists') ||
    error.code === 'email_exists'
  );
}

/**
 * Cria o primeiro usuário administrador com validações estritas e sem vazar segredos.
 */
export async function createFirstAdmin({
  env = process.env,
  envFile,
  email,
  password,
  confirmProjectRef,
  createClientImpl = createClient,
} = {}) {
  const targetEnvFile = envFile ?? DEFAULT_ENV_FILE;
  if (fs.existsSync(targetEnvFile)) {
    loadEnvFile(targetEnvFile, env);
  }

  const missing = REQUIRED_ENVS.filter((key) => !env[key]?.trim());
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'MISSING_ENV',
      error: `Variáveis ausentes: ${missing.join(', ')}`,
    };
  }

  const rawUrl = env.NEXT_PUBLIC_SUPABASE_URL.trim();
  const projectRef = extractProjectRef(rawUrl);
  if (!projectRef) {
    return {
      ok: false,
      code: 'INVALID_URL',
      error: 'NEXT_PUBLIC_SUPABASE_URL inválida ou fora do padrão *.supabase.co.',
    };
  }

  const expectedRef = env.EXPECTED_PROJECT_REF?.trim();
  if (expectedRef && expectedRef !== projectRef) {
    return {
      ok: false,
      code: 'PROJECT_MISMATCH',
      error: `project_ref divergente: esperado "${expectedRef}", obtido "${projectRef}".`,
    };
  }

  const confirmed = (confirmProjectRef ?? env.CONFIRM_PROJECT_REF ?? '').trim();
  if (!confirmed || confirmed !== projectRef) {
    return {
      ok: false,
      code: 'CONFIRMATION_FAILED',
      error: `Confirmação recusada: digite exatamente "${projectRef}" para continuar.`,
    };
  }

  const cleanEmail = (email ?? env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, code: 'INVALID_EMAIL', error: 'E-mail de administrador inválido.' };
  }

  const cleanPassword = password ?? env.ADMIN_PASSWORD ?? '';
  if (!isValidPassword(cleanPassword)) {
    return {
      ok: false,
      code: 'INVALID_PASSWORD',
      error: 'Senha inválida: informe ao menos 8 caracteres.',
    };
  }

  const client = createClientImpl(rawUrl, env.SUPABASE_SERVICE_ROLE_KEY.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let result;
  try {
    result = await client.auth.admin.createUser({
      email: cleanEmail,
      password: cleanPassword,
      email_confirm: true,
      app_metadata: { role: 'admin' },
    });
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: 'Falha de rede ao comunicar com o Supabase Auth.',
    };
  }

  if (result.error) {
    if (isAlreadyExistsError(result.error)) {
      return {
        ok: false,
        code: 'ALREADY_EXISTS',
        error:
          'Este e-mail já está cadastrado. Nenhum dado foi alterado. Verifique ou promova manualmente no Supabase Dashboard se for intencional.',
      };
    }
    return {
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Não foi possível criar o usuário administrador no Supabase Auth.',
    };
  }

  return {
    ok: true,
    projectRef,
    userId: result.data?.user?.id ?? null,
    email: cleanEmail,
  };
}

/**
 * Lê senha no terminal em modo raw exibindo apenas `*` por caractere.
 * Restaura o modo original do terminal e remove todos os listeners em qualquer saída.
 */
export function readMaskedPassword(
  prompt = 'Senha do administrador (mínimo 8 caracteres): ',
  { stdin = input, stdout = output } = {},
) {
  if (!stdin?.isTTY || typeof stdin.setRawMode !== 'function') {
    return Promise.reject(
      new Error('Terminal não interativo: defina a variável temporária ADMIN_PASSWORD.'),
    );
  }

  return new Promise((resolve, reject) => {
    const wasRaw = Boolean(stdin.isRaw);
    let password = '';
    let settled = false;

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.removeListener('end', onEnd);
      stdin.removeListener('error', onError);
      try {
        stdin.setRawMode(wasRaw);
      } catch {
        // Ignora erro caso o stream já tenha sido fechado
      }
      if (typeof stdin.pause === 'function') {
        stdin.pause();
      }
    };

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };

    const onEnd = () => {
      stdout.write('\n');
      finish(reject, new Error('Entrada encerrada inesperadamente.'));
    };

    const onError = () => {
      stdout.write('\n');
      finish(reject, new Error('Erro ao ler a senha do terminal.'));
    };

    const onData = (chunk) => {
      const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      for (const ch of text) {
        if (ch === '\u0003') {
          stdout.write('\n');
          finish(reject, new Error('Operação cancelada pelo usuário.'));
          return;
        }
        if (ch === '\r' || ch === '\n') {
          stdout.write('\n');
          finish(resolve, password);
          return;
        }
        if (ch === '\u0004') {
          stdout.write('\n');
          finish(reject, new Error('Entrada encerrada inesperadamente.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (password.length > 0) {
            password = password.slice(0, -1);
            stdout.write('\b \b');
          }
          continue;
        }
        if (ch.charCodeAt(0) >= 0x20) {
          password += ch;
          stdout.write('*');
        }
      }
    };

    try {
      stdin.setRawMode(true);
      if (typeof stdin.resume === 'function') stdin.resume();
      stdin.on('data', onData);
      stdin.on('end', onEnd);
      stdin.on('error', onError);
      stdout.write(prompt);
    } catch {
      finish(reject, new Error('Não foi possível iniciar a leitura segura da senha.'));
    }
  });
}

function parseArgs(argv) {
  let envFile;
  for (const arg of argv) {
    if (arg.startsWith('--env-file=')) {
      envFile = arg.slice('--env-file='.length);
    } else if (arg.startsWith('--password') || arg.startsWith('--service-role')) {
      throw new Error('Não passe senha ou service_role por argumento de linha de comando.');
    }
  }
  return { envFile };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let envFile;
  try {
    ({ envFile } = parseArgs(process.argv.slice(2)));
  } catch (err) {
    console.error(`[CREATE_ADMIN] Erro: ${err.message}`);
    process.exit(1);
  }

  const targetEnvFile = envFile ?? DEFAULT_ENV_FILE;
  if (fs.existsSync(targetEnvFile)) {
    loadEnvFile(targetEnvFile, process.env);
  }

  const projectRef = extractProjectRef(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
  let confirmProjectRef = process.env.CONFIRM_PROJECT_REF;
  let email = process.env.ADMIN_EMAIL;
  let password = process.env.ADMIN_PASSWORD;

  if (projectRef && (!confirmProjectRef || !email)) {
    const rl = readline.createInterface({ input, output });
    try {
      console.log(`[CREATE_ADMIN] Projeto de destino: ${projectRef}`);
      if (!confirmProjectRef) {
        confirmProjectRef = await rl.question(`Digite "${projectRef}" para confirmar: `);
      }
      if (!email) {
        email = await rl.question('E-mail do administrador: ');
      }
    } finally {
      rl.close();
    }
  }

  if (projectRef && !password) {
    try {
      password = await readMaskedPassword('Senha do administrador (mínimo 8 caracteres): ');
    } catch (err) {
      console.error(`[CREATE_ADMIN] Erro: ${err.message}`);
      process.exit(1);
    }
  }

  const result = await createFirstAdmin({
    env: process.env,
    envFile,
    email,
    password,
    confirmProjectRef,
  });

  if (!result.ok) {
    console.error(`[CREATE_ADMIN] Erro (${result.code}): ${result.error}`);
    process.exit(1);
  }

  console.log(
    `[CREATE_ADMIN] OK — Administrador criado no projeto ${result.projectRef} (id=${result.userId}).`,
  );
}

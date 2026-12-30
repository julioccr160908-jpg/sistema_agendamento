import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { createFirstAdmin, readMaskedPassword } from './create-admin.mjs';

function makeFakeTty(initialRaw = false) {
  const stdin = new EventEmitter() as EventEmitter & {
    isTTY: boolean;
    isRaw: boolean;
    setRawMode: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
  };
  stdin.isTTY = true;
  stdin.isRaw = initialRaw;
  stdin.setRawMode = vi.fn((mode: boolean) => {
    stdin.isRaw = mode;
  });
  stdin.resume = vi.fn();
  stdin.pause = vi.fn();

  let out = '';
  const stdout = {
    write(chunk: string) {
      out += chunk;
      return true;
    },
  };

  return { stdin, stdout, getOutput: () => out };
}

const validEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://abc123.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-test-key',
  SUPABASE_SERVICE_ROLE_KEY: 'sr-super-secret-value',
};

describe('scripts/create-admin.mjs', () => {
  it('falha quando credenciais obrigatórias estão ausentes', async () => {
    const res = await createFirstAdmin({
      env: {},
      envFile: '/nonexistent/.env',
      email: 'admin@example.invalid',
      password: 'Password123!',
      confirmProjectRef: 'abc123',
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('MISSING_ENV');
  });

  it('falha para URL inválida', async () => {
    const res = await createFirstAdmin({
      env: { ...validEnv, NEXT_PUBLIC_SUPABASE_URL: 'https://invalid.example.com' },
      envFile: '/nonexistent/.env',
      email: 'admin@example.invalid',
      password: 'Password123!',
      confirmProjectRef: 'abc123',
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_URL');
  });

  it('falha quando EXPECTED_PROJECT_REF diverge', async () => {
    const res = await createFirstAdmin({
      env: { ...validEnv, EXPECTED_PROJECT_REF: 'other999' },
      envFile: '/nonexistent/.env',
      email: 'admin@example.invalid',
      password: 'Password123!',
      confirmProjectRef: 'abc123',
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('PROJECT_MISMATCH');
  });

  it('falha quando confirmação do project_ref é recusada', async () => {
    const createUser = vi.fn();
    const res = await createFirstAdmin({
      env: validEnv,
      envFile: '/nonexistent/.env',
      email: 'admin@example.invalid',
      password: 'Password123!',
      confirmProjectRef: 'wrong',
      createClientImpl: () => ({ auth: { admin: { createUser } } }) as never,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('CONFIRMATION_FAILED');
    expect(createUser).not.toHaveBeenCalled();
  });

  it('cria administrador com email_confirm=true e app_metadata.role=admin', async () => {
    const createUser = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-uuid-1' } },
      error: null,
    });
    const res = await createFirstAdmin({
      env: validEnv,
      envFile: '/nonexistent/.env',
      email: 'Admin@Example.Invalid',
      password: 'StrongPassword123!',
      confirmProjectRef: 'abc123',
      createClientImpl: () => ({ auth: { admin: { createUser } } }) as never,
    });
    expect(res.ok).toBe(true);
    expect(res.userId).toBe('user-uuid-1');
    expect(createUser).toHaveBeenCalledWith({
      email: 'admin@example.invalid',
      password: 'StrongPassword123!',
      email_confirm: true,
      app_metadata: { role: 'admin' },
    });
  });

  it('não atualiza nem promove usuário quando o e-mail já está cadastrado', async () => {
    const createUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'A user with this email address has already been registered' },
    });
    const updateUserById = vi.fn();
    const res = await createFirstAdmin({
      env: validEnv,
      envFile: '/nonexistent/.env',
      email: 'existing@example.invalid',
      password: 'StrongPassword123!',
      confirmProjectRef: 'abc123',
      createClientImpl: () => ({ auth: { admin: { createUser, updateUserById } } }) as never,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('ALREADY_EXISTS');
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('não vaza senha ou service_role em falha da API', async () => {
    const secretPassword = 'UltraSecretPassword!99';
    const createUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: `internal failure ${secretPassword} ${validEnv.SUPABASE_SERVICE_ROLE_KEY}` },
    });
    const res = await createFirstAdmin({
      env: validEnv,
      envFile: '/nonexistent/.env',
      email: 'admin@example.invalid',
      password: secretPassword,
      confirmProjectRef: 'abc123',
      createClientImpl: () => ({ auth: { admin: { createUser } } }) as never,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('AUTH_ERROR');
    expect(res.error).not.toContain(secretPassword);
    expect(res.error).not.toContain(validEnv.SUPABASE_SERVICE_ROLE_KEY);
  });

  it('lê senha mascarada e restaura o modo do terminal após sucesso', async () => {
    const { stdin, stdout, getOutput } = makeFakeTty(false);
    const promise = readMaskedPassword('Senha: ', { stdin, stdout });
    stdin.emit('data', 'abc12345');
    stdin.emit('data', '\r');

    await expect(promise).resolves.toBe('abc12345');
    expect(getOutput()).toBe('Senha: ********\n');
    expect(stdin.isRaw).toBe(false);
    expect(stdin.pause).toHaveBeenCalledTimes(1);
    expect(stdin.listenerCount('data')).toBe(0);
    expect(stdin.listenerCount('end')).toBe(0);
    expect(stdin.listenerCount('error')).toBe(0);
  });

  it('trata backspace corretamente sem expor caracteres', async () => {
    const { stdin, stdout, getOutput } = makeFakeTty(false);
    const promise = readMaskedPassword('Senha: ', { stdin, stdout });
    stdin.emit('data', 'abx\u007fc');
    stdin.emit('data', '\n');

    await expect(promise).resolves.toBe('abc');
    expect(getOutput()).toContain('***\b \b*\n');
    expect(getOutput()).not.toContain('abx');
  });

  it('permite retorno de senha vazia para validação posterior', async () => {
    const { stdin, stdout } = makeFakeTty(false);
    const promise = readMaskedPassword('Senha: ', { stdin, stdout });
    stdin.emit('data', '\n');
    await expect(promise).resolves.toBe('');
    expect(stdin.isRaw).toBe(false);
  });

  it('cancela em Ctrl+C e restaura o terminal', async () => {
    const { stdin, stdout } = makeFakeTty(false);
    const promise = readMaskedPassword('Senha: ', { stdin, stdout });
    stdin.emit('data', 'abc');
    stdin.emit('data', '\u0003');

    await expect(promise).rejects.toThrow('cancelada');
    expect(stdin.isRaw).toBe(false);
    expect(stdin.listenerCount('data')).toBe(0);
  });

  it('restaura o terminal após erro no stream', async () => {
    const { stdin, stdout } = makeFakeTty(false);
    const promise = readMaskedPassword('Senha: ', { stdin, stdout });
    stdin.emit('error', new Error('boom'));

    await expect(promise).rejects.toThrow('Erro ao ler a senha');
    expect(stdin.isRaw).toBe(false);
    expect(stdin.listenerCount('error')).toBe(0);
  });

  it('rejeita leitura interativa em terminal não-TTY sem ADMIN_PASSWORD', async () => {
    const stdin = Object.assign(new EventEmitter(), { isTTY: false });
    const stdout = { write: vi.fn() };
    await expect(readMaskedPassword('Senha: ', { stdin, stdout })).rejects.toThrow('ADMIN_PASSWORD');
  });

  it('funciona em modo não interativo quando ADMIN_PASSWORD é fornecida no ambiente', async () => {
    const createUser = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-env-1' } },
      error: null,
    });
    const res = await createFirstAdmin({
      env: { ...validEnv, ADMIN_EMAIL: 'admin@example.invalid', ADMIN_PASSWORD: 'EnvPassword123!' },
      envFile: '/nonexistent/.env',
      confirmProjectRef: 'abc123',
      createClientImpl: () => ({ auth: { admin: { createUser } } }) as never,
    });
    expect(res.ok).toBe(true);
    expect(createUser).toHaveBeenCalledWith({
      email: 'admin@example.invalid',
      password: 'EnvPassword123!',
      email_confirm: true,
      app_metadata: { role: 'admin' },
    });
  });
});

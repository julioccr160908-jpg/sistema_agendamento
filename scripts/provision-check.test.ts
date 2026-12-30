import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { loadEnvFile, runProvisionCheck } from './provision-check.mjs';

describe('scripts/provision-check.mjs', () => {
  it('falha quando variáveis obrigatórias estão ausentes', async () => {
    const res = await runProvisionCheck({ env: {}, envFile: '/nonexistent/.env', checkHealth: false });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toContain('NEXT_PUBLIC_SUPABASE_URL');
    expect(res.errors[0]).toContain('SUPABASE_SERVICE_ROLE_KEY');
  });

  it('falha para URL inválida', async () => {
    const res = await runProvisionCheck({
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-secret-val',
        SUPABASE_SERVICE_ROLE_KEY: 'sr-secret-val',
      },
      envFile: '/nonexistent/.env',
      checkHealth: false,
    });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toContain('URL válida');
    expect(res.errors.join(' ')).not.toContain('sr-secret-val');
  });

  it('falha quando EXPECTED_PROJECT_REF diverge do project_ref da URL', async () => {
    const res = await runProvisionCheck({
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'https://abc123.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-val',
        SUPABASE_SERVICE_ROLE_KEY: 'sr-val',
        EXPECTED_PROJECT_REF: 'xyz789',
      },
      envFile: '/nonexistent/.env',
      checkHealth: false,
    });
    expect(res.ok).toBe(false);
    expect(res.projectRef).toBe('abc123');
    expect(res.errors[0]).toContain('divergente');
  });

  it('carrega arquivo de ambiente sem sobrescrever variáveis existentes', () => {
    const tmpFile = path.join(os.tmpdir(), `provision-check-${Date.now()}.env`);
    fs.writeFileSync(
      tmpFile,
      [
        'NEXT_PUBLIC_SUPABASE_URL=https://fromfile.supabase.co',
        'NEXT_PUBLIC_SUPABASE_ANON_KEY=from-file-anon',
        'SUPABASE_SERVICE_ROLE_KEY=from-file-sr',
      ].join('\n'),
      'utf8',
    );
    try {
      const env: Record<string, string | undefined> = {
        NEXT_PUBLIC_SUPABASE_URL: 'https://existing.supabase.co',
      };
      expect(loadEnvFile(tmpFile, env)).toBe(true);
      expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe('https://existing.supabase.co');
      expect(env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe('from-file-anon');
      expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe('from-file-sr');
    } finally {
      fs.unlinkSync(tmpFile);
    }
  });

  it('trata falha de conectividade sem expor credenciais', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    const res = await runProvisionCheck({
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'https://abc123.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'super-anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'super-sr-key',
      },
      envFile: '/nonexistent/.env',
      checkHealth: true,
      fetchImpl: fetchMock,
    });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toContain('Falha de rede');
    expect(res.errors.join(' ')).not.toContain('super-anon-key');
    expect(res.errors.join(' ')).not.toContain('super-sr-key');
  });
});

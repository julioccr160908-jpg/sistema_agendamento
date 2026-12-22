#!/usr/bin/env node
/**
 * Aplica todas as migrations em `supabase/migrations` em um PostgreSQL de testes.
 * Cria apenas os shims mínimos de roles/schemas do Supabase (anon, authenticated,
 * auth.jwt(), storage.buckets/objects) para validar as migrations em PostgreSQL puro.
 *
 * NUNCA execute contra um banco de produção.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

const dbUrl = process.env.TEST_DATABASE_URL;
if (!dbUrl) {
  console.error('[CI_MIGRATIONS] TEST_DATABASE_URL não definida.');
  process.exit(1);
}

const SUPABASE_SHIMS_SQL = `
  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin;
    end if;
  end $$;

  create schema if not exists auth;
  create or replace function auth.jwt() returns jsonb
  language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  $$;

  create schema if not exists storage;
  create table if not exists storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false
  );
  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets(id),
    name text
  );
  alter table storage.objects enable row level security;
`;

async function main() {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  try {
    console.log('[CI_MIGRATIONS] Aplicando shims mínimos do Supabase...');
    await client.query(SUPABASE_SHIMS_SQL);

    const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`[CI_MIGRATIONS] Aplicando ${file}...`);
      await client.query(sql);
    }

    // Grants padrão do Supabase para que as políticas RLS sejam efetivamente avaliadas
    await client.query(`
      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.jwt() to anon, authenticated;
      grant usage on schema public to anon, authenticated;
      grant select, insert, update, delete on all tables in schema public to anon, authenticated;
    `);

    console.log(`[CI_MIGRATIONS] OK — ${files.length} migrations aplicadas.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[CI_MIGRATIONS] Erro:', err);
  process.exit(1);
});

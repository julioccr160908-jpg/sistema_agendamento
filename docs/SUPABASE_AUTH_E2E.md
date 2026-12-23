# Testes E2E de Autenticação Real (`SUPABASE_AUTH_E2E.md`)

## Objetivo

Validar o fluxo real de autenticação do **Supabase GoTrue** (emissão de JWT, `app_metadata.role`, tentativa de elevação via `updateUser()`, `refreshSession()`, `signOut()` e RLS real) em um workflow separado (`.github/workflows/supabase-auth-e2e.yml`), sem deixar o CI principal (`validate.yml`) lento.

## Execução no GitHub Actions

O workflow `Supabase Auth E2E` roda:
- Manualmente via **Actions → Supabase Auth E2E → Run workflow** (`workflow_dispatch`).
- Automaticamente toda segunda-feira às `06:00 UTC`.

## Execução local no Windows 11 (Docker Desktop)

1. Verifique se o Docker Desktop está em execução:
   ```powershell
   docker info
   ```
   Se não estiver, abra o Docker Desktop manualmente antes de continuar.
2. Inicie apenas os serviços essenciais (economiza RAM em máquinas de 8 GB):
   ```powershell
   supabase start --exclude studio,imgproxy,inbucket,logflare,vector,edge-runtime
   ```
3. Defina as variáveis retornadas por `supabase status`:
   ```powershell
   $env:SUPABASE_LOCAL_URL="..."
   $env:SUPABASE_LOCAL_ANON_KEY="..."
   $env:SUPABASE_LOCAL_SERVICE_ROLE_KEY="..."
   ```
4. Execute os testes:
   ```powershell
   npx vitest run packages/booking-core/src/services/supabase-auth-e2e.test.ts
   ```
5. Encerre os serviços após o uso:
   ```powershell
   supabase stop --no-backup
   ```

## Notas de Confiabilidade (Fase 3.2.2)

- **Versão do Supabase CLI fixada no CI:** `3.7.0`, correspondente ao valor `v3.7.0` registrado em `supabase/.temp/cli-latest` neste checkout.
- **Validação dos JWTs:** o teste decodifica o payload e confere `sub`, `role`, `app_metadata.role`, `iss`, `iat` e `exp`. Essa leitura não verifica a assinatura; autenticação e autorização são exercitadas na prática pelas requisições autenticadas ao GoTrue/PostgREST local e pelas políticas RLS.
- **Testes condicionais ignorados sem serviços locais:** na suíte completa, os 7 skips são 2 casos deste arquivo (usuário comum e administrador), condicionados a `SUPABASE_LOCAL_URL`, `SUPABASE_LOCAL_ANON_KEY` e `SUPABASE_LOCAL_SERVICE_ROLE_KEY`, mais 5 casos em `audit-lgpd.integration.test.ts`, condicionados a `TEST_DATABASE_URL`. Os 2 E2E cobrem autenticação GoTrue, tentativa de elevação, RLS e isolamento/acesso de dados. Os 5 PostgreSQL verificam INSERT permitido e UPDATE/DELETE bloqueados no `audit_log`, leitura/inserção RLS como `anon`, e existência de `bookings.anonymized_at`; o caso RLS cobre autorização, mas nenhum dos cinco cobre autenticação GoTrue. A integração PostgreSQL também não executa automaticamente migrations: requer um banco de teste já preparado com schema e migration 0003.
- **Efeito colateral em `audit_log`:** a migration `0003_audit_and_lgpd.sql` instala um trigger que bloqueia `UPDATE` e `DELETE`. O registro criado pelo E2E permanece no banco local após o teste, por design; a limpeza reporta falha se qualquer outra operação de teardown falhar. O CI inicia um Supabase local descartável e executa `supabase stop --no-backup` mesmo se os testes falharem. Para reiniciar manualmente o banco local e remover esse registro, execute `supabase db reset` na raiz do repositório; isso reaplica as migrations e apaga os dados locais existentes. O reset não é executado pelo teste.

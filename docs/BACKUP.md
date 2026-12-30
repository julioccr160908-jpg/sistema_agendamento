# Backup e Restauração de Instalação Independente (`BACKUP.md`)

Cada cliente possui um projeto Supabase, banco de dados, credenciais e Storage independentes. Este guia descreve um procedimento simples, seguro e reproduzível para proteger e recuperar uma instalação.

> **Aviso:** um backup só deve ser considerado validado após um teste real de restauração em um ambiente descartável.

---

## 1. O que precisa ser protegido

1. **Dados e estrutura do schema `public`:**
   - Tabelas: `services`, `professionals`, `professional_services`, `business_hours`, `time_offs`, `holidays`, `bookings`, `settings` (singleton `id = 1`) e `audit_log`.
   - Constraints, triggers e funções: `bookings_no_overlap`, `bookings_no_overlap_any_professional`, `bookings_set_updated_at`, `audit_log_immutable`, `public.is_admin()` e `public.set_updated_at()`.
   - Políticas RLS e permissões por coluna (`0009_professionals_public_read.sql`).
2. **Usuários do Supabase Auth (`auth.users`):**
   - Contas administrativas e seus metadados `app_metadata: { "role": "admin" }`.
   - **Importante:** `pg_dump` do schema `public` **não** inclui usuários do Auth.
3. **Arquivos do Storage (`site-assets`):**
   - Logos e imagens enviadas pelo painel administrativo.
   - **Importante:** `pg_dump` **não** inclui os arquivos binários do Storage (apenas metadados internos).
4. **Configurações de ambiente (fora do Git):**
   - Lista de variáveis necessárias (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e, se usada, `ADMIN_EMAILS`).

---

## 2. Backups automáticos do Supabase vs. exportação manual

- **Plano Free:** não inclui backups diários automáticos nem Point-in-Time Recovery (PITR). É necessário realizar exportação lógica manual (`pg_dump`).
- **Planos pagos (Pro+):** oferecem backups diários automáticos e opção de PITR conforme o plano contratado. Consulte a documentação e a tabela de preços atual do Supabase.

---

## 3. Backup lógico antes de atualizações ou migrations

1. **Confirme o projeto de destino** (`project_ref`) antes de executar qualquer comando.
2. **Não grave senhas ou tokens** em scripts, arquivos versionados ou histórico do terminal. Utilize prompt de senha ou variável de ambiente temporária removida após o uso.
3. **Use o Session Pooler quando necessário:** em redes sem suporte a IPv6, o host direto `db.<project_ref>.supabase.co` pode falhar. Nesses casos, utilize o **Session Pooler** (`*.pooler.supabase.com:5432`) exibido em *Connect* no Supabase Dashboard.
4. **Execute a exportação lógica do schema `public`** para um arquivo **fora do repositório**:

```bash
pg_dump --schema=public --format=custom --no-owner --no-privileges \
  -h <HOST_DO_BANCO_OU_POOLER> -p 5432 -U <USUARIO> -d postgres \
  -f "<CAMINHO_SEGURO>/backup-<project_ref>-YYYYMMDD-HHMM.dump"
```

> **Compatibilidade:** utilize um `pg_dump` com versão principal igual ou superior à do PostgreSQL do projeto Supabase. Extensões e schemas gerenciados pelo Supabase (`auth`, `storage`, `realtime`) não são exportados por `--schema=public` — a extensão `btree_gist` é recriada pela migration `0001`.

5. **Proteja o arquivo gerado:**
   - Armazene fora do repositório Git, com controle de acesso restrito e criptografia.
   - Nomeie sempre com `project_ref` e data/hora (`backup-<project_ref>-YYYYMMDD-HHMM.dump`).
6. **Verifique se o dump não está vazio e pode ser lido:**

```bash
pg_restore --list "<CAMINHO_SEGURO>/backup-<project_ref>-YYYYMMDD-HHMM.dump"
```

7. **Registre separadamente** os e-mails e `app_metadata.role` dos administradores (sem senhas) e baixe uma cópia dos arquivos do bucket `site-assets` caso sejam críticos.

---

## 4. Restauração em caso de falha

> **Regra:** prefira sempre restaurar em um **projeto Supabase novo e descartável** para diagnóstico e validação. Não sobrescreva um banco ativo sem diagnóstico prévio.

1. **Crie um novo projeto Supabase** dedicado à recuperação.
2. **Aplique as migrations integradas à `main`**, em ordem (`0001`..`0007`, `0009` e `0010`), se for restaurar apenas os dados.
   - Não inclua `0008_custom_theme_settings.sql` enquanto ela não estiver incorporada à `main`.
   - Não restaure indiscriminadamente schemas gerenciados pelo Supabase (`auth`, `storage`, `realtime`).
3. **Restaure apenas os dados do schema `public`** sobre as migrations já aplicadas (use `--data-only` para evitar conflito com tabelas, constraints e triggers criados pelas migrations):

```bash
pg_restore --schema=public --data-only --no-owner --no-privileges \
  -h <HOST_NOVO_BANCO_OU_POOLER> -p 5432 -U <USUARIO> -d postgres \
  "<CAMINHO_SEGURO>/backup-<project_ref>-YYYYMMDD-HHMM.dump"
```

> **Nota:** em uma restauração com `--data-only`, o registro singleton `settings` (`id = 1`) criado pela migration `0001` pode gerar conflito de chave primária; se necessário, limpe apenas a linha padrão recém-criada no banco novo antes da restauração ou utilize um dump gerado com `--data-only` / `--on-conflict-do-nothing` conforme a versão do PostgreSQL.

4. **Recrie os administradores** sem copiar senhas, utilizando o script seguro do repositório:

```powershell
node --env-file=apps/studio-sandbox/.env.local scripts/create-admin.mjs
```

5. **Recupere o Storage (`site-assets`):** reenvie o logo pelo painel em `/painel/configuracoes` ou restaure os arquivos no bucket `site-assets`.
6. **Valide o ambiente** antes de apontar o domínio:

```powershell
node --env-file=apps/studio-sandbox/.env.local scripts/provision-check.mjs
```

---

## 5. Checklist de verificação pós-restauração

- [ ] Contagem de registros conferida em `services`, `professionals`, `bookings`, `settings` (`id = 1`) e `audit_log`.
- [ ] Constraints e triggers confirmados (`bookings_no_overlap`, `bookings_no_overlap_any_professional`, `bookings_set_updated_at`, `audit_log_immutable`).
- [ ] RLS e proteção de colunas ativos (`anon` bloqueado em `bookings`, `audit_log` e `professionals.email`).
- [ ] `/api/health` responde HTTP `200`.
- [ ] Login administrativo funciona em `/login` e abre `/painel`.
- [ ] Página pública `/agendar` lista serviços, profissionais e horários corretamente.

---

## 6. Rotina recomendada

- **Antes de toda migration ou atualização:** backup lógico obrigatório + verificação com `pg_restore --list`.
- **Frequência periódica:** definir conforme o volume e criticidade de cada cliente (ex.: semanal no Free via `pg_dump` manual ou diário automático em planos pagos).
- **Retenção e cópias:** manter cópias independentes fora do provedor principal, com acesso restrito e criptografia.

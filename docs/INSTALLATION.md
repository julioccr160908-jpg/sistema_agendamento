# Instalação de Novo Cliente (`INSTALLATION.md`)

Cada cliente possui uma instalação independente: projeto Supabase próprio, banco de dados dedicado, credenciais exclusivas e administradores próprios.

---

## 1. Criar projeto Supabase e aplicar migrations

1. Crie um novo projeto Supabase exclusivo para o cliente.
2. Aplique as migrations presentes na branch `main`, exatamente nesta ordem, via `supabase db push` ou SQL Editor:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_booking_overlap_any_professional.sql`
   - `supabase/migrations/0003_audit_and_lgpd.sql`
   - `supabase/migrations/0004_site_appearance_and_maps.sql`
   - `supabase/migrations/0005_theme_mode.sql`
   - `supabase/migrations/0006_site_assets.sql`
   - `supabase/migrations/0007_rls_admin_role.sql`
   - `supabase/migrations/0009_professionals_public_read.sql`
   - `supabase/migrations/0010_bookings_updated_at_trigger.sql`

> **Nota:** `0008_custom_theme_settings.sql` ainda não foi incorporada à `main` (aguarda PR #6) e não deve ser executada como parte desta sequência até que seja mesclada.
> **Nota de rede:** caso o host direto `db.<project_ref>.supabase.co` não esteja acessível em redes apenas IPv4, utilize a string de conexão do **Session Pooler** (`*.pooler.supabase.com:5432`) disponível em *Connect* no Supabase Dashboard. O pooler não é obrigatório em ambientes com suporte a IPv6.

---

## 2. Configurar Supabase Auth e primeiro administrador

No Supabase Dashboard do projeto do cliente:

1. **Desative cadastros públicos (*public signups*):** em *Authentication → Providers → Email* (e nas configurações de *Sign In / Providers*).
2. **Configure *Site URL*:** em *Authentication → URL Configuration*, defina o domínio de produção da instalação do cliente.
3. **Configure *Redirect URLs*:** adicione as URLs de retorno permitidas da instalação do cliente (por exemplo, `https://seu-dominio.com/**`).
4. **Crie o primeiro administrador:**
   - **Opção manual (Dashboard):** em *Authentication → Users*, crie o usuário do administrador e defina `app_metadata` com:
     ```json
     { "role": "admin" }
     ```
   - **Opção por script (Windows/Node >= 22):**
     ```powershell
     node --env-file=apps/studio-sandbox/.env.local scripts/create-admin.mjs
     ```
     O script exibe o `project_ref` de destino, exige confirmação digitada (ou `CONFIRM_PROJECT_REF=<project_ref>`), lê a senha de forma **mascarada** (exibindo apenas `*`) em terminal interativo ou via variável temporária `ADMIN_PASSWORD` em modo não interativo (remova a variável após o uso), **nunca** aceita senha ou `SUPABASE_SERVICE_ROLE_KEY` por argumento CLI e **não promove** e-mails já cadastrados (se o e-mail já existir, verifique manualmente no Supabase Dashboard).

   O sistema valida `app_metadata.role === 'admin'` tanto no servidor (`requireAdminUser()`) quanto nas políticas RLS (`public.is_admin()`).

---

## 3. Variáveis de ambiente

Baseie-se em `apps/studio-sandbox/.env.example`.

### Obrigatórias
- `NEXT_PUBLIC_SUPABASE_URL` — URL do projeto Supabase do cliente.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — chave anônima pública do projeto Supabase do cliente.
- `SUPABASE_SERVICE_ROLE_KEY` — chave privilegiada **exclusiva do servidor** (nunca use prefixo `NEXT_PUBLIC_` e nunca exponha ao navegador).

### Opcional
- `ADMIN_EMAILS` — lista separada por vírgulas de e-mails autorizados no servidor como fallback. O padrão recomendado é utilizar `app_metadata.role = 'admin'`.

### Verificação antes do build/deploy
Execute o script abaixo para validar a presença das variáveis obrigatórias do Supabase, conferir o `project_ref` e checar conectividade básica sem expor valores secretos:

```bash
node --env-file=apps/studio-sandbox/.env.local scripts/provision-check.mjs
```

O script também tenta carregar `apps/studio-sandbox/.env.local` automaticamente quando nenhuma variável foi informada no ambiente (ou outro arquivo via `--env-file=<caminho>`). Para confirmar explicitamente o projeto de destino, defina `EXPECTED_PROJECT_REF=<project_ref>`.

> **Segurança:** nunca versione `.env.local`, mantenha `SUPABASE_SERVICE_ROLE_KEY` exclusivamente no servidor, confirme sempre o `project_ref` antes de aplicar migrations e realize backup antes de executar migrations em produção.

---

## 4. Build e deploy

Requisitos:
- Node.js `>= 22.0.0` (conforme `package.json`).
- Variáveis de ambiente configuradas no provedor de hospedagem (ou em `apps/studio-sandbox/.env.local` para uso local).

Comandos reais disponíveis no repositório:

```bash
npm ci
npm run typecheck
npm run build -w @agendamento/studio-sandbox
```

Para desenvolvimento local:

```bash
npm run dev
```

---

## 5. Checklist pós-instalação

- [ ] Verificar `/api/health` (deve retornar HTTP `200` com `status: "ok"`).
- [ ] Fazer login em `/painel` com o primeiro usuário administrador.
- [ ] Cadastrar as configurações da empresa em `/painel/configuracoes`.
- [ ] Criar ao menos um serviço em `/painel/servicos`.
- [ ] Criar ao menos um profissional em `/painel/profissionais` e vinculá-lo ao serviço.
- [ ] Configurar os horários comerciais em `/painel/disponibilidade`.
- [ ] Acessar `/agendar` e confirmar que serviços, profissionais e horários aparecem corretamente.
- [ ] Realizar um agendamento de teste, confirmar e/ou cancelar em `/painel/agendamentos`.

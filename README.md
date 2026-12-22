# Sistema de Agendamento Personalizável

Plataforma de agendamento online multi-instalação (monorepo npm workspaces). Cada empresa cliente possui sua própria aplicação Next.js, projeto Supabase, banco PostgreSQL e credenciais isoladas — sem banco compartilhado entre clientes.

## Estrutura do Monorepo

| Caminho | Descrição |
| --- | --- |
| `packages/booking-core` | `@agendamento/booking-core` — domínio, cálculo de slots, buffer, fuso horário, validação Zod, repositórios Supabase, auditoria e LGPD |
| `apps/studio-sandbox` | Aplicação Next.js 14 (App Router) com landing page (`/`), agendamento público (`/agendar`), política de privacidade (`/privacidade`), login (`/login`) e painel administrativo (`/painel`) |
| `supabase/migrations` | Migrations SQL versionadas (`0001` a `0004`) |
| `docs/` | Documentação de arquitetura, provisionamento, atualizações, compatibilidade e LGPD |

## Funcionalidades

- **Agendamento público (`/agendar`)**: escolha de serviço, profissional (ou qualquer disponível), data e horário com revalidação server-side, rate limiting e proteção contra conflitos de horário no PostgreSQL (`EXCLUDE USING gist` com `tstzrange` + trigger `pg_advisory_xact_lock`).
- **Painel administrativo (`/painel`)**:
  - Carregamento server-side (SSR) com `loading.tsx` e layout responsivo (mobile e desktop).
  - **Serviços**: CRUD completo, preço em Reais (`R$`) convertido para centavos e ordenação por drag-and-drop.
  - **Profissionais**: CRUD completo e vínculo com serviços.
  - **Disponibilidade**: horários de funcionamento, folgas/bloqueios e feriados.
  - **Agendamentos**: listagem, filtros, confirmação e cancelamento.
  - **Configurações**: dados do estabelecimento, link de localização (Google Maps) e cores de aparência aplicadas dinamicamente na página inicial.
- **Segurança & Auditoria**:
  - Autenticação via Supabase Auth (`supabase.auth.getUser()`) em todas as Server Actions administrativas (`requireAdminUser()`).
  - Proteção contra Open Redirect no login (`sanitizeRedirectPath()`).
  - Tabela `audit_log` append-only (trigger `audit_log_immutable` bloqueia `UPDATE`/`DELETE`) com registro automático nas 19 ações administrativas de escrita e LGPD.
- **Adequação técnica à LGPD**:
  - Exportação e anonimização de dados do titular no painel (`exportCustomerDataAction` e `anonymizeCustomerDataAction`).
  - Página pública `/privacidade` alimentada pelas configurações da empresa.
  - Documentação de medidas técnicas e pendências jurídicas em [docs/LGPD.md](docs/LGPD.md).

## Como executar localmente

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Copie `apps/studio-sandbox/.env.example` para `apps/studio-sandbox/.env.local` e preencha:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-ou-publishable
   SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role-ou-secret
   ```

3. **Aplique as migrations no Supabase:**
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase db push --remote
   ```

4. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:3000`.

## Scripts úteis

```bash
npm run dev        # Inicia o app em modo desenvolvimento
npm test           # Executa a suíte Vitest
npm run typecheck  # Checagem TypeScript no core e no app
```

## Testes de integração PostgreSQL

O arquivo `packages/booking-core/src/services/audit-lgpd.integration.test.ts` valida a migration `0003` (trigger `audit_log_immutable`, bloqueio de `UPDATE`/`DELETE`, RLS e coluna `anonymized_at`) quando a variável `TEST_DATABASE_URL` é definida apontando para um PostgreSQL local descartável.

## Documentação adicional

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/PROVISIONAMENTO.md](docs/PROVISIONAMENTO.md)
- [docs/ATUALIZACOES.md](docs/ATUALIZACOES.md)
- [docs/PRODUCAO.md](docs/PRODUCAO.md)
- [docs/LGPD.md](docs/LGPD.md)

## Rodapé

Desenvolvido por Júlio Carneiro — https://juliocarneirox.vercel.app

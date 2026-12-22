# Auditoria Técnica Completa — Sistema de Agendamento (`sistema_agendamento_V2`)

**Data da auditoria:** 22 de dezembro de 2026  
**Escopo:** Monorepo completo (`packages/booking-core`, `apps/studio-sandbox`, `supabase/migrations`, testes e configurações).  
**Modelo comercial alvo:** Instalação dedicada por cliente (*single-tenant* por deploy e por projeto Supabase), com manutenção centralizada e personalização visual por cliente.

---

## 1. Resumo Executivo

O projeto apresenta uma **base arquitetural sólida e bem direcionada** para o modelo de negócio desejado (um projeto Supabase e um deploy por cliente). A separação entre o núcleo de domínio (`@agendamento/booking-core`) e a aplicação Next.js (`apps/studio-sandbox`) é clara, o cálculo de disponibilidade é puro e bem testado, e há proteção real contra *double-booking* no PostgreSQL via `EXCLUDE USING gist`.

Contudo, a auditoria identificou **problemas concretos** que afetam a confiabilidade do agendamento, a segurança de autorização, a consistência de dados e a operabilidade multi-cliente:

- **2 problemas críticos** (concorrência/disponibilidade inconsistente para "qualquer profissional" e autorização RLS/Auth permissiva demais para qualquer usuário autenticado).
- **5 problemas altos** (logout que não limpa cookies de sessão, estatísticas duplicadas/incorretas no dashboard, acoplamento de UI/Supabase no `booking-core`, rate limiter em memória incompatível com *serverless* multi-instância e validação incompleta de vínculo profissional–serviço em `createBooking`).
- **4 problemas médios** (queries duplicadas na criação de agendamento, tratamento heterogêneo de erros e auditoria nas Server Actions, filtro de status inconsistente entre leitura de slots e constraint SQL, e duplicação de DDL entre migrations `0004` e `0005`).
- **3 problemas baixos** (placeholders estáticos em `siteConfig` vs. configurações dinâmicas no banco, `SlotGrid` acoplado a classes Tailwind fixas dificultando white-label, e suíte de testes de integração pulada sem cobertura de concorrência real).

---

## 2. Arquitetura Atual

```text
sistema_agendamento_V2/
├── packages/booking-core/        # Núcleo compartilhado
│   ├── src/domain/               # Tipos puros e regras de sobreposição (overlaps.ts)
│   ├── src/services/             # Casos de uso (slots.ts, booking-service.ts, rate-limit.ts, errors.ts)
│   ├── src/validation/           # Schemas Zod compartilhados
│   ├── src/supabase/             # Repositório SupabaseBookingRepo (client injetado)
│   └── src/ui/                   # Componente React SlotGrid.tsx (Tailwind)
├── apps/studio-sandbox/          # Aplicação Next.js 14 (App Router) por cliente
│   ├── src/app/agendar/          # Fluxo público de agendamento + Server Actions
│   ├── src/app/painel/           # Painel administrativo + Server Actions + cache em memória
│   ├── src/app/api/              # Route Handlers (health, auth/logout, painel/dashboard, painel/logo)
│   ├── src/lib/supabase/         # publicClient (anon), getAdminClient (service_role), requireAdminUser
│   └── src/middleware.ts         # Checagem rápida de cookie sb-*-auth-token
└── supabase/migrations/          # 0001 a 0006 (schema, triggers, RLS, LGPD, tema, storage)
```

### Isolamento das Regras de Negócio
- **Interface vs. Negócio:** Bem isolado em `slots.ts` e `booking-service.ts` (funções puras recebem dados e retornam resultados tipados).
- **Banco vs. Negócio:** Parcialmente acoplado. O `booking-core` exporta `SupabaseBookingRepo` diretamente na raiz (`src/index.ts`) junto com `SlotGrid` (React/Tailwind). Além disso, `apps/studio-sandbox/src/app/api/painel/dashboard/route.ts` faz queries diretas ao Supabase fora do repositório.

---

## 3. Pontos Positivos

1. **Prevenção de *double-booking* no banco (`0001_initial_schema.sql`):** Uso de `EXCLUDE USING gist` com `tstzrange(starts_at, ends_at, '[)')` garante integridade mesmo sob concorrência extrema.
2. **Cálculo de slots puro e determinístico (`slots.ts`):** `computeDaySlots` não faz I/O, trata fuso horário via `Intl` (`zonedToUtc`, `utcToZonedDate`), considera DST, pausas, feriados recorrentes, *time offs* e *buffer*.
3. **Injeção de dependência no repositório:** `SupabaseBookingRepo` recebe `SupabaseClient` por construtor e não acessa `process.env`.
4. **Auditoria *append-only* (`0003_audit_and_lgpd.sql`):** Trigger `prevent_audit_log_mutation()` impede `UPDATE` e `DELETE` em `audit_log`, e há suporte a anonimização LGPD em `bookings`.
5. **Tipagem e testes unitários:** `npm run typecheck` passa sem erros e 69 testes unitários passam (`vitest run`).

---

## 4. Problemas Encontrados (Classificados por Gravidade)

### 🔴 CRÍTICOS

#### C1. Inconsistência e falso positivo de disponibilidade para "Qualquer Profissional" (`professionalId = null`)
- **Tipo:** Comprovado (concorrência e regra de negócio).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/supabase/repositories.ts` (`loadSlotContext`, linhas 285–291)
  - `supabase/migrations/0002_booking_overlap_any_professional.sql` (linhas 1–39)
- **Explicação simples:** Quando o cliente escolhe "Qualquer profissional" (`professionalId = null`), `loadSlotContext` busca apenas agendamentos onde `professional_id IS NULL`. Ele **ignora** agendamentos já feitos para profissionais específicos. Porém, na hora de salvar, o trigger `prevent_booking_overlap_any_professional` bloqueia qualquer reserva com `professional_id IS NULL` se houver **qualquer** reserva ativa no mesmo horário (mesmo que existam outros profissionais livres). Resultado: o cliente vê o horário como disponível na tela, mas recebe erro ao tentar agendar, ou um único agendamento bloqueia toda a empresa.
- **Solução recomendada:** Definir claramente a regra de negócio para "Qualquer profissional": (a) alocar automaticamente um profissional livre no momento do `createBooking` dentro de uma transação/RPC no PostgreSQL, ou (b) calcular a disponibilidade agregada considerando a capacidade de todos os profissionais ativos que atendem o serviço. Remover a restrição global de `pg_advisory_xact_lock(741203)` + `new.professional_id is null` que bloqueia a empresa inteira.
- **Impacto esperado:** Elimina falhas frustrantes no checkout e permite múltiplos atendimentos simultâneos por profissionais diferentes.

#### C2. Políticas RLS e `requireAdminUser()` concedem acesso administrativo a qualquer usuário autenticado
- **Tipo:** Comprovado (segurança e autorização).
- **Arquivos envolvidos:**
  - `supabase/migrations/0001_initial_schema.sql` (linhas 141–205)
  - `apps/studio-sandbox/src/lib/supabase/auth.ts` (`requireAdminUser`, linhas 15–51)
- **Explicação simples:** Todas as políticas RLS para `authenticated` usam `using (true) with check (true)`. Além disso, `requireAdminUser()` apenas verifica se existe um JWT válido no Supabase Auth, sem checar *role* (ex.: `app_metadata.role === 'admin'`) ou lista de administradores. Se o *signup* do Supabase Auth estiver habilitado no projeto do cliente (padrão em novos projetos Supabase) ou se houver usuários comuns cadastrados, qualquer usuário logado pode ler/alterar/excluir serviços, profissionais, agendamentos (PII) e configurações.
- **Solução recomendada:** (1) Exigir verificação de papel administrativo (`app_metadata.role === 'admin'` ou tabela `admin_users`) em `requireAdminUser()`; (2) Restringir as políticas RLS `authenticated` no banco para checar `auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'`; (3) Documentar no checklist de provisionamento a desativação de *public signups* no Supabase Auth.
- **Impacto esperado:** Impede escalação de privilégio e acesso indevido a dados pessoais (PII) de clientes.

---

### 🟠 ALTOS

#### A1. Rota de Logout descarta a remoção dos cookies de sessão
- **Tipo:** Comprovado (segurança / autenticação).
- **Arquivos envolvidos:**
  - `apps/studio-sandbox/src/app/api/auth/logout/route.ts` (linhas 4–31)
- **Explicação simples:** A rota cria um objeto `response = NextResponse.next(...)` e configura o cliente Supabase para remover os cookies nesse `response`. Porém, ao final da função, ela retorna um **novo** `NextResponse.redirect(new URL('/login', request.url))`, descartando o `response` anterior e seus cabeçalhos `Set-Cookie`. O navegador continua com o cookie de sessão ativo.
- **Solução recomendada:** Criar o `NextResponse.redirect(...)` primeiro e configurar os handlers `set` e `remove` de cookies diretamente nele, ou copiar os cookies de `response` para o `redirect`.
- **Impacto esperado:** Garante que o logout invalide efetivamente a sessão no navegador.

#### A2. Dashboard administrativo duplica contagem de agendamentos e zera cancelados
- **Tipo:** Comprovado (lógica / desempenho).
- **Arquivos envolvidos:**
  - `apps/studio-sandbox/src/app/api/painel/dashboard/route.ts` (linhas 33–88)
- **Explicação simples:**
  1. `allBookings` concatena `weekBookingsData` e `todayBookings`, contando os agendamentos de hoje **duas vezes** nas métricas `totalBookingsWeek`, `pendingBookings` e `confirmedBookings`.
  2. `weekBookingsData` filtra `.neq('status', 'cancelled')`, fazendo com que `stats.cancelledBookings` seja sempre `0`.
  3. `repo.findBookingsForDay(new Date(todayStr + 'T00:00:00'), null)` cria uma `Date` no fuso local do servidor (UTC na Vercel) em vez do fuso do negócio, e passa `professionalId = null` (filtrando apenas agendamentos sem profissional).
- **Solução recomendada:** Mover a agregação do dashboard para um método dedicado no `SupabaseBookingRepo` (ou RPC SQL), usando `businessDayUtcBounds` para o fuso do negócio, sem duplicar registros de hoje e contabilizando cancelados corretamente.
- **Impacto esperado:** Métricas confiáveis no painel e remoção de queries diretas ao Supabase na camada de API.

#### A3. Rate Limiter em memória é ineficaz em ambiente *serverless* (Vercel)
- **Tipo:** Risco potencial / arquitetural (segurança e disponibilidade).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/services/rate-limit.ts` (`InMemoryRateLimiter`)
  - `apps/studio-sandbox/src/app/agendar/actions.ts` (linhas 29–31)
- **Explicação simples:** O `InMemoryRateLimiter` armazena contadores em um `Map` na memória do processo Node.js. Em deploys *serverless* (como Vercel, evidenciado por `.vercel/`), cada invocação ou instância fria tem sua própria memória, permitindo que um atacante ultrapasse facilmente o limite de 5 agendamentos / 10 min.
- **Solução recomendada:** Manter a interface `RateLimiter` no `booking-core` e implementar um adaptador distribuído opcional (ex.: Upstash Redis ou tabela/RPC leve no próprio Supabase) para produção *serverless*.
- **Impacto esperado:** Proteção real contra spam de agendamentos e enumeração de horários.

#### A4. `createBooking` não valida se o profissional atende o serviço escolhido
- **Tipo:** Comprovado (integridade de regra de negócio).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/services/booking-service.ts` (linhas 54–73)
- **Explicação simples:** `getDaySlots` verifica se o profissional está vinculado ao serviço em `professional_services`, mas `createBooking` (chamado na efetivação da reserva) verifica apenas se o profissional está ativo, sem checar o vínculo com o `serviceId`. Um cliente mal-intencionado pode enviar uma Server Action forjada vinculando qualquer profissional a qualquer serviço.
- **Solução recomendada:** Adicionar a verificação de vínculo `professional_services` em `createBooking` antes de prosseguir com a reserva.
- **Impacto esperado:** Garante integridade das regras de negócio no ponto de escrita.

#### A5. Acoplamento de React/Tailwind e Supabase na exportação raiz do `@agendamento/booking-core`
- **Tipo:** Comprovado (arquitetura e manutenção multi-cliente).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/index.ts` (linhas 1–24)
  - `packages/booking-core/src/ui/SlotGrid.tsx`
- **Explicação simples:** `packages/booking-core/src/index.ts` reexporta `SupabaseBookingRepo` e `./ui` (`SlotGrid`) na mesma entrada que os tipos e serviços puros. Isso obriga qualquer consumidor do núcleo a carregar dependências de UI/React e Supabase, além de `SlotGrid` usar classes Tailwind fixas (`bg-neutral-900`, `text-neutral-900`) que não respeitam as cores personalizadas (`primaryColor`, `secondaryColor`, `themeMode`) do cliente.
- **Solução recomendada:** Manter `./ui` apenas no subpath `@agendamento/booking-core/ui` (removendo `export * from './ui'` do `index.ts` raiz) e parametrizar `SlotGrid` via CSS variables / props de tema.
- **Impacto esperado:** Desacoplamento limpo entre domínio, infraestrutura e UI, facilitando a personalização visual por cliente.

---

### 🟡 MÉDIOS

#### M1. Queries duplicadas na criação de agendamento
- **Tipo:** Comprovado (desempenho).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/services/booking-service.ts` (`createBooking`)
  - `packages/booking-core/src/supabase/repositories.ts` (`insertBooking`, `insertBookingWithConflictCheck`)
- **Explicação simples:** `createBooking` já busca `service` e `sameDay` bookings. Ao chamar `repo.insertBooking(input, endsAt)`, o repositório chama `findServiceById` novamente e `insertBookingWithConflictCheck` chama `findBookingsForRange` novamente — gerando 2 round-trips extras desnecessários ao banco em toda criação de reserva.
- **Solução recomendada:** Passar os dados já validados ou simplificar `insertBooking` para executar apenas o `INSERT` protegido pela constraint `23P01`.
- **Impacto esperado:** Redução de latência no fluxo crítico de agendamento.

#### M2. Tratamento heterogêneo de auditoria e códigos de erro nas Server Actions do painel
- **Tipo:** Comprovado (tratamento de erros e confiabilidade).
- **Arquivos envolvidos:**
  - `apps/studio-sandbox/src/app/painel/actions.ts` (linhas 392–513)
- **Explicação simples:** Algumas actions usam `recordAuditSafely` (não falham a operação principal se o log falhar), enquanto `confirmBookingAction`, `cancelBookingAction`, `exportCustomerDataAction` e `anonymizeCustomerDataAction` chamam `repo.recordAuditLog` diretamente — podendo retornar erro ao usuário mesmo após a mutação já ter sido commitada no banco. Além disso, vários blocos `catch` retornam `code: 'VALIDATION'` mesmo para `UnauthorizedError` ou falhas de infraestrutura.
- **Solução recomendada:** Padronizar um wrapper/handler de Server Actions no painel que trate `UnauthorizedError`, `BookingError`, erros Zod e falhas de auditoria de forma uniforme.
- **Impacto esperado:** Respostas consistentes para o frontend e menor chance de estados inconsistentes.

#### M3. Filtro de status inconsistente entre leitura de slots e constraint SQL
- **Tipo:** Comprovado (regra de negócio).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/supabase/repositories.ts` (`loadSlotContext`, linha 284)
  - `supabase/migrations/0001_initial_schema.sql` (linha 128)
- **Explicação simples:** A constraint SQL `bookings_no_overlap` bloqueia sobreposição apenas para `status in ('pending', 'confirmed')`. Já `loadSlotContext` filtra `.neq('status', 'cancelled')`, fazendo com que agendamentos `no_show` ou `completed` continuem bloqueando horários na grade pública.
- **Solução recomendada:** Alinhar `loadSlotContext` (e `findBookingsForDay` / `findBookingsForRange`) para filtrar `.in('status', ['pending', 'confirmed'])`.
- **Impacto esperado:** Consistência total entre disponibilidade exibida e disponibilidade aceita pelo banco.

#### M4. Duplicação de DDL entre migrations `0004` e `0005`
- **Tipo:** Comprovado (manutenção de banco).
- **Arquivos envolvidos:**
  - `supabase/migrations/0004_site_appearance_and_maps.sql`
  - `supabase/migrations/0005_theme_mode.sql`
- **Explicação simples:** A migration `0004` já adiciona `theme_mode` com `check (theme_mode in ('light', 'dark'))`, e a `0005` repete a adição de `theme_mode` e recria a constraint. Embora idempotente, gera ruído na evolução do schema.
- **Solução recomendada:** Manter como histórico (não alterar migrations já aplicadas em clientes), mas adotar revisão de migrations antes de *merge* para evitar redundâncias futuras.
- **Impacto esperado:** Histórico de migrations mais limpo para novos provisionamentos.

---

### 🔵 BAIXOS

#### B1. Coexistência de `siteConfig` estático (placeholders `{{...}}`) com `SiteSettings` dinâmico no banco
- **Tipo:** Comprovado (organização e manutenção).
- **Arquivos envolvidos:**
  - `apps/studio-sandbox/src/config/site.ts`
  - `apps/studio-sandbox/src/app/layout.tsx`
- **Explicação simples:** `layout.tsx` usa `siteConfig.nomeEmpresa` (`'{{NOME_EMPRESA}}'`) no `<title>`, enquanto as páginas internas buscam `companyName`, `primaryColor`, `logoUrl` e `themeMode` da tabela `settings` no Supabase.
- **Solução recomendada:** Gerar `metadata` dinamicamente via `generateMetadata()` lendo `settings` (com fallback seguro), reduzindo a necessidade de editar código por cliente.
- **Impacto esperado:** Facilita o modelo de manutenção única para múltiplas instalações.

#### B2. Testes de integração (`audit-lgpd.integration.test.ts`) pulados e ausência de testes de concorrência real
- **Tipo:** Comprovado (testes).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/services/audit-lgpd.integration.test.ts` (5 testes *skipped*)
- **Explicação simples:** A suíte unitária cobre bem `slots.ts` e `overlaps.ts`, mas os 5 testes de integração estão pulados por dependerem de banco ativo, e não há teste automatizado simulando concorrência real contra o PostgreSQL para validar `23P01` e `professionalId = null`.
- **Solução recomendada:** Configurar pipeline de CI com Supabase local (`supabase start`) ou Postgres efêmero para rodar os testes de integração e concorrência.
- **Impacto esperado:** Maior confiança em atualizações futuras do núcleo.

#### B3. `SlotGrid` não utiliza tokens de tema do cliente
- **Tipo:** Comprovado (personalização visual).
- **Arquivos envolvidos:**
  - `packages/booking-core/src/ui/SlotGrid.tsx`
- **Explicação simples:** O componente usa cores fixas (`bg-neutral-900`), ignorando `primaryColor` e `themeMode`.
- **Solução recomendada:** Usar variáveis CSS (`var(--color-primary)`) ou props de estilo.
- **Impacto esperado:** Personalização visual consistente em todo o fluxo de agendamento.

---

## 5. Dependências entre as Correções

1. **C2 (Autorização / RLS)** e **A1 (Logout)** formam a base de segurança do painel e devem ser corrigidas juntas antes de qualquer exposição em produção.
2. **C1 ("Qualquer profissional")** e **M3 (Filtro de status)** afetam diretamente a mesma query (`loadSlotContext`) e o trigger `0002`, devendo ser resolvidos em conjunto.
3. **A4 (Vínculo profissional–serviço em `createBooking`)** e **M1 (Queries duplicadas)** tocam `booking-service.ts` e `repositories.ts`, sendo ideal aplicá-los na mesma etapa.
4. **A5 (Desacoplamento do `booking-core`)** prepara o terreno para **B3 (Tema no `SlotGrid`)**.

---

## 6. Plano de Execução por Etapas

- **Etapa 1 — Segurança e Autenticação (Imediato):** Corrigir `logout/route.ts` (A1), implementar checagem de role `admin` em `requireAdminUser()` e restringir políticas RLS (C2).
- **Etapa 2 — Integridade de Agendamento e Concorrência:** Resolver a regra de `professionalId = null` (C1), alinhar filtro de status `['pending', 'confirmed']` (M3), validar vínculo `professional_services` em `createBooking` (A4) e eliminar queries duplicadas (M1).
- **Etapa 3 — Painel Administrativo e Observabilidade:** Corrigir agregação do dashboard (A2), padronizar tratamento de erros e auditoria nas Server Actions (M2) e avaliar adaptador distribuído de rate limit (A3).
- **Etapa 4 — White-label e Manutenção Multi-cliente:** Separar `./ui` do `index.ts` raiz do `booking-core` (A5), tematizar `SlotGrid` (B3), tornar `metadata` dinâmica (B1) e ativar testes de integração no CI (B2).

---

## 7. Lista de Mudanças Recomendadas em Ordem de Prioridade

1. **[Crítico] C2:** Restringir políticas RLS e `requireAdminUser()` para exigir papel `admin`.
2. **[Crítico] C1:** Corrigir lógica de disponibilidade e concorrência para `professionalId = null` ("Qualquer profissional").
3. **[Alto] A1:** Corrigir limpeza de cookies na rota `/api/auth/logout`.
4. **[Alto] A4:** Validar vínculo `professional_services` dentro de `createBooking`.
5. **[Alto] A2:** Corrigir contagem duplicada, status cancelados e fuso horário na API `/api/painel/dashboard`.
6. **[Alto] A3:** Preparar adaptador distribuído de rate limiting para deploys *serverless*.
7. **[Alto] A5:** Remover `export * from './ui'` do `index.ts` raiz do `@agendamento/booking-core`.
8. **[Médio] M3:** Alinhar filtro de status em `loadSlotContext` para `['pending', 'confirmed']`.
9. **[Médio] M1:** Eliminar queries duplicadas entre `createBooking` e `insertBookingWithConflictCheck`.
10. **[Médio] M2:** Padronizar tratamento de erros e `recordAuditSafely` nas Server Actions do painel.
11. **[Baixo] B3:** Parametrizar cores/tema no `SlotGrid`.
12. **[Baixo] B1:** Substituir `siteConfig` estático em `layout.tsx` por `generateMetadata()` dinâmico.
13. **[Baixo] B2:** Habilitar testes de integração e concorrência no CI.
14. **[Médio] M4:** Manter `0004`/`0005` como histórico e adotar revisão de migrations para novos clientes.

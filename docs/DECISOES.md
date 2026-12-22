# Decisões arquiteturais (ADRs)

> Registro cronológico das decisões relevantes: problema → alternativas → escolha → impacto.
> O panorama geral vive em `ARCHITECTURE.md`; este arquivo documenta escolhas pontuais.

---

## ADR-001 — Monorepo npm workspaces com Core como fonte TypeScript

**Data:** Fase 1 · **Status:** aceita

- **Problema:** compartilhar a lógica de agendamento entre ~100 instalações sem copiar código e sem brigar com o build do Next.js.
- **Alternativas:** (a) copiar código por projeto — drift garantido; (b) monorepo com `transpilePackages` — apps consomem o TS fonte do Core; (c) pacote npm publicado (GitHub Packages) — versionamento explícito, mas exige build/CI.
- **Escolha:** (b) agora, com (c) como evolução natural quando a distribuição exigir.
- **Impacto:** zero build extra do Core; `apps/* → packages/booking-core → supabase-js` é a única direção de dependência permitida.

## ADR-002 — Isolamento por infraestrutura, não por `tenant_id`

**Data:** Fase 1 · **Status:** aceita

- **Problema:** multi-tenant centralizado vira risco único (um bug de RLS vaza dados de todos os clientes) e trava a personalização.
- **Escolha:** cada cliente tem projeto Supabase, credenciais e deploy próprios. Sem `tenant_id` em tabela alguma.
- **Impacto:** atualizações de schema são migrations aplicadas por projeto; provisionamento documentado em `PROVISIONAMENTO.md`.

## ADR-003 — Fuso horário via `Intl.DateTimeFormat`, sem biblioteca de fuso

**Data:** Fase 2 · **Status:** aceita

- **Problema:** slots precisam respeitar o fuso IANA do negócio (configurável por cliente), inclusive DST.
- **Alternativas:** `date-fns-tz`/`luxon` — dependências extras; `Intl` nativo — cobre o caso (conversão zoned↔UTC e formatação) sem peso.
- **Escolha:** `Intl.DateTimeFormat` com fuso IANA (default `America/Sao_Paulo`), intervalos meio-abertos.
- **Impacto:** `slots.ts` expõe `zonedToUtc`/`utcToZonedDate`/`getTimezoneOffsetMinutes` puras e testáveis.

## ADR-004 — Placeholders `{{PLACEHOLDER}}` em string literals JSX

**Data:** Fase 2 · **Status:** aceita

- **Problema:** instalações white-label precisam de pontos de substituição unívocos, sem risco de interpretação como expressão.
- **Escolha:** placeholders `{{NOME}}` sempre dentro de string literals JSX: `{'{{NOME}}'}`; config central em `src/config/site.ts`.
- **Impacto:** substituição mecanicamente verificável em provisionamento.

---

## ADR-005 — Disponibilidade lê via `service_role` no servidor; anon nunca vê bookings/time-offs

**Data:** Fase 3 · **Status:** aceita

- **Problema:** a grade de horários de `/agendar` precisa saber quais slots estão ocupados — mas isso depende de `bookings` e `time_offs`, que contêm PII (nome, telefone, e-mail dos clientes) e cujo RLS (migration 0001) **bloqueia leitura anônima de propósito**. Expor `bookings` ao anon para "facilitar" a consulta de disponibilidade vazareria dados de clientes e contornaria a política definida na Fase 1.
- **Alternativas:**
  1. Abrir RLS de leitura anônima em `bookings`/`time_offs` e consultar do navegador — viola o modelo de PII; qualquer um listaria agendamentos via API pública.
  2. View SQL que expõe só `starts_at`/`ends_at` ao anon — aproximação melhor, mas cria superfície extra de RLS para auditar e ainda revela ocupação bruta.
  3. **Consulta server-side com `service_role`**, devolvendo ao navegador apenas a grade derivada (labels `HH:MM` + status `available|booked|blocked`) — nenhum dado bruto cruza a fronteira.
- **Escolha:** 3. O endpoint de disponibilidade (Server Action `getAvailability` no app) monta um `SupabaseBookingRepo` com `getAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`, server-only) e chama `getDaySlots` do Core. A chave nunca chega ao cliente; a resposta contém somente `{ date, professionalId, slots[{ startsAtUtc, label, status }] }`.
- **Impacto:** toda consulta de disponibilidade é server round-trip (aceitável — um clique por dia/serviço); RLS continua sendo a defesa para leituras autenticadas do painel; o Core continua puro (recebe o client pronto por injeção).

## ADR-006 — Prevenção de double-booking em três camadas

**Data:** Fase 3 · **Status:** aceita

- **Problema:** duas pessoas podem tentar reservar o mesmo horário simultaneamente (requisito explícito do prompt). Frontend nunca é fonte de verdade; o banco é a última linha de defesa.
- **Camadas (da UX para o banco):**
  1. **UX:** a grade de slots já marca `booked`/`blocked`; slots ocupados nem são clicáveis.
  2. **Servidor:** `createBooking` (Core) revalida tudo server-side — serviço/profissional ativos, lead time, horizonte, feriado, time-off e sobreposição (com buffer) — antes de inserir.
  3. **Banco:** constraint `EXCLUDE USING gist` em `bookings` (migration 0001) rejeita sobreposição no nível do Postgres, cobrindo a corrida entre dois processos que passaram pela revalidação ao mesmo tempo. Violação (SQLSTATE `23P01`) é interpretada como `SLOT_TAKEN` e devolvida como mensagem amigável — nunca como erro 500.
- **Alternativas descartadas:** lock pessimista (transação serializada) — custo desnecessário para o volume; `SELECT … FOR UPDATE` — o constraint já dá a garantia atômica.
- **Impacto:** `createBooking` captura `BookingError('SLOT_TAKEN')` vinda do repo e converte para `{ ok: false }`; erros não-domínio propagam (não engolimos bugs). Testado em `business-day-bounds.test.ts`.

## ADR-007 — Rate limiting em memória, single-instance, por IP

**Data:** Fase 3 · **Status:** aceita

- **Problema:** `/agendar` cria agendamentos e consulta disponibilidade via Server Actions — superfície aberta a abuso (spam de reservas, scraping de grade).
- **Alternativas:** Redis/Upstash — funciona multi-instância, mas é uma dependência externa por cliente (custo + setup por provisionamento); em memória — zero dependência, mas não compartilha estado entre instâncias.
- **Escolha:** `InMemoryRateLimiter` (janela deslizante por chave = IP): criação 5 req/10min, disponibilidade 120 req/min. Escopo honesto: **protege deploys single-instance** — que é o modelo (1 deploy por cliente). Se um dia houver multi-instância, trocar por Redis mantendo a interface `RateLimiter`.
- **Impacto:** o Core não toca em `headers()`/`process.env` — a chave (IP) chega pronta do app; estourar cota devolve mensagem amigável com `retryAfterSec`.

# Arquitetura — Plataforma de Agendamento Personalizável

> Status: **Implementada e validada até a Fase 7**. O sandbox é a instalação de referência; credenciais e deploy de clientes são externos.
> Fonte dos requisitos: `prompt.md`.

---

## 1. Visão geral

Plataforma de agendamento comercializada como **serviço personalizado**: cada cliente recebe uma instalação própria (landing page + `/agendar` + `/painel`), com banco Supabase próprio, credenciais próprias e deploy próprio. A lógica comum vive em um **Booking Core** versionado, distribuído como pacote npm interno e atualizado de forma controlada, cliente a cliente.

**Meta:** ~100 instalações administráveis sem que cada uma vire um projeto diferente.

```
                        ┌──────────────────────────────┐
                        │      @booking/core (npm)     │
                        │  domínio · serviços · slots  │
                        │  repositórios Supabase       │
                        │  schemas Zod · UI reutilizável│
                        │  versão única, sem credenciais│
                        └──────────┬───────────────────┘
                                   │  dependência versionada
              ┌────────────────────┼────────────────────┐
              ▼                    ▼                    ▼
      ┌───────────────┐   ┌───────────────┐   ┌───────────────┐
      │ Cliente A     │   │ Cliente B     │   │ Sandbox       │
      │ (Vercel app)  │   │ (Vercel app)  │   │ (referência)  │
      │ landing + app │   │ landing + app │   │ landing + app │
      └──────┬────────┘   └──────┬────────┘   └──────┬────────┘
             │ env próprio       │                   │
             ▼                   ▼                   ▼
      ┌───────────────┐   ┌───────────────┐   ┌───────────────┐
      │ Supabase A    │   │ Supabase B    │   │ Supabase S    │
      │ Auth+DB+RLS   │   │ Auth+DB+RLS   │   │ Auth+DB+RLS   │
      └───────────────┘   └───────────────┘   └───────────────┘
```

O isolamento é **na infraestrutura** (banco, auth e deploy separados), não em filtros `tenant_id`.

---

## 2. Decisão central: como compartilhar o Core

### Problema
Compartilhar lógica de negócio entre projetos Next.js sem brigar com Server/Client Components, Server Actions, Route Handlers e variáveis de ambiente.

### Alternativas consideradas

| Alternativa | Prós | Contras |
|---|---|---|
| **A. Copiar código entre projetos** | Zero complexidade inicial | N correções idênticas; drift garantido; inviável a 100 clientes |
| **B. Monorepo com pacote de código-fonte** (`transpilePackages`) | Sem build extra; IDE funciona; apps consomem o Core como fonte TS | Requer workspace; Next precisa transpilar o pacote |
| **C. Pacote npm publicado (GitHub Packages)** | Consumo limpo `npm i @booking/core@x.y.z`; versionamento explícito; rollback trivial | Exige build/CI do pacote; custo de setup inicial |

### Escolha: **B agora (monorepo), C como evolução natural**

O repositório nasce como **monorepo npm workspaces**:

```
sistema_agendamento_V2/
├── prompt.md                    # requisitos originais (fonte da verdade)
├── CLAUDE.md
├── docs/                        # decisões, runbooks, checklist de provisionamento
├── packages/
│   └── booking-core/            # o Core (TypeScript puro + React)
│       ├── src/
│       │   ├── domain/          # tipos, entidades, regras puras (sem I/O)
│       │   ├── services/        # casos de uso (criar agendamento, slots...)
│       │   ├── validation/      # schemas Zod (client + server)
│       │   ├── supabase/        # repositórios (recebem client injetado)
│       │   ├── ui/              # componentes React reutilizáveis ("use client")
│       │   └── index.ts         # barra pública de exportação
│       └── package.json
├── apps/
│   └── studio-sandbox/          # instalação de referência (template de cliente)
│       ├── src/app/             # (landing) + /agendar + /painel
│       ├── src/config/site.ts   # identidade visual/textos da instalação
│       └── .env.local           # credenciais do Supabase do sandbox
└── supabase/
    └── migrations/              # SQL versionado, aplicado por projeto cliente
```

- Na fase inicial, os apps importam `@booking/core` resolvido pelo **workspace** (`"dependencies": { "@booking/core": "workspace:*" }` → via `transpilePackages` no Next, o Core compila junto com o app — sem etapa de build separada).
- Quando o Core estiver estável, publica-se em **GitHub Packages** (`@juliocarneiro/booking-core`) e as instalações passam a fixar versões (`"@booking/core": "1.4.2"`). O import e o código **não mudam** — só a origem da dependência. Essa é a migração barata que a Fase 6 valida.
- Isso responde diretamente à ressalva do prompt (seção 6): rotas do App Router **nunca** moram no Core. O Core expõe: funções de domínio (server-safe), schemas Zod, componentes React marcados com `"use client"` quando necessários, e **factories** de Server Actions que o app chama passando seu próprio client Supabase. Variáveis de ambiente só existem nos apps; o Core recebe tudo por parâmetro.

### Impacto na manutenção
- Correção no Core = um commit no pacote + bump de versão nas instalações (automatizável depois).
- Landing page de cada cliente pode mudar completamente sem tocar no sistema de agendamento.
- Risco: disciplinar o que entra no Core (se começar a acumular caso de uso específico de um cliente, vira bala de prata inchada). Regra: **só entra no Core o que serve a ≥2 instalações**.

---

## 3. Modelo de dados (por projeto Supabase)

Mesmo schema para todas as instalações — a personalização é de dados/config, não de estrutura.

```
services            id, name, description, duration_min, price_cents,
                    active, sort_order
professionals       id, name, slug, bio, email, phone, active, sort_order
professional_services  professional_id ↔ service_id  (quem atende o quê)

business_hours      weekday (0–6), start_time, end_time, break_start, break_end,
                    professional_id (null = horário da empresa)

time_off            professional_id (null = empresa), starts_at, ends_at, reason
holidays            date, name, recurring_yearly bool

bookings            id, service_id, professional_id, customer_name, customer_phone,
                    customer_email, starts_at, ends_at, status
                    (pending | confirmed | cancelled | completed | no_show),
                    notes, created_at, updated_at
settings            singleton: nome da empresa, contatos, regras de agendamento
                    (antecedência mín./máx., slot granularidade, buffer entre
                    agendamentos, fuso horário)

audit_log           id, actor, action, entity, entity_id, payload, created_at
```

### Prevenção de double-booking (o ponto mais sensível)
Três camadas, porque uma só pode falhar:
1. **Banco:** constraint `EXCLUDE USING gist` em `bookings` — dois agendamentos ativos do mesmo profissional com intervalos sobrepostos são **fisicamente impossíveis** (extensão `btree_gist`), mesmo sob concorrência extrema.
2. **Servidor:** antes de inserir, o serviço recalcula os slots e revalida que o horário escolhido ainda está livre (protege contra cancelamento de serviço inativo, fuso, etc.).
3. **Frontend:** apenas cosmético (desabilita slots ocupados). Nunca fonte de verdade.

Como o slot é calculado a partir de duração + horário de trabalho + pausas + feriados + ausências + agendamentos existentes, a constraint no banco é o único ponto de garantia absoluta; o cálculo determina *o que é oferecido*, o banco garante *o que é aceito*.

### Segurança por instalação
- **RLS habilitada em todas as tabelas.** Tabelas públicas (`services`, `professionals`, `business_hours`) leem via `anon` com policy de `SELECT` restritiva; tudo que é sensível (`bookings`, `settings`, `audit_log`) só via `authenticated` ou `service_role` no servidor.
- Escrita pública de agendamento **nunca** direto no banco: passa por Route Handler/Server Action que valida com Zod, aplica rate limiting e insere com `service_role` após revalidação de disponibilidade.
- `service_role` só em variáveis **server-only** (sem prefixo `NEXT_PUBLIC_`), jamais no bundle.
- Rate limiting no endpoint público (por IP, janela deslizante simples em memória ou Upstash se necessário) e proteção CSRF nos handlers de mutação (Origin check + Server Actions já mitigam por padrão no Next).

---

## 4. Fluxo `/agendar` (público)

Wizard de 5 passos, um por tela (mobile-first): **Serviço → Profissional → Data/Hora → Dados → Confirmação**.

- Slots calculados **no servidor** (Route Handler) por chamada de passo, com cache curto por `professional+service+date` para aguentar picos.
- Ao confirmar: POST → Zod → rate limit → revalidação de slot → insert → se conflito de constraint, retorna 409 com mensagem amigável e re-render dos slots.
- Confirmação na tela + (fase posterior) mensagem via WhatsApp/e-mail.
- Estados projetados: loading (skeletons), vazio (nenhum serviço/horário), erro compreensível, `prefers-reduced-motion` respeitado.

## 5. Fluxo `/painel` (admin)

- Login via **Supabase Auth** (magic link ou e-mail+senha por instalação; usuários criados manualmente pelo dono).
- Middleware Next protege `/painel/*` (checa sessão server-side; redireciona para `/painel/login`).
- Layout com sidebar: **Dashboard · Agendamentos · Serviços · Equipe · Disponibilidade · Configurações**, conforme lista de funcionalidades do prompt (seção 4).
- Toda mutação passa por Server Action que valida com Zod e usa o client autenticado do usuário (nunca `service_role` para operações que o próprio dono faz).
- Linguagem para leigos: microcopy clara, confirmação antes de destruir, sem jargão técnico.

---

## 6. Provisionamento de um novo cliente (runbook resumido)

1. `git clone` do template (cópia de `apps/studio-sandbox`) → novo repo `cliente-nome`.
2. Criar projeto Supabase novo → rodar `supabase/migrations` (aplica o schema completo).
3. Preencher `src/config/site.ts` (nome, contatos, cores, `{{PLACEHOLDER}}` → conteúdo real).
4. Configurar `.env.local`/env vars da Vercel com as chaves do Supabase novo.
5. Criar usuário admin no Supabase Auth.
6. Deploy na Vercel + domínio próprio.
7. Registrar a instalação no **registro de clientes** (planilha/repos interno: cliente, versão do Core, versão das migrations, data da última atualização) — base do controle de atualizações/rollback.

Custo estimado por cliente após o primeiro: horas, não dias.

## 7. Distribuição de atualizações do Core

- O Core tem **semver** (`@booking/core@1.2.3`). Cada instalação fixa a versão no `package.json`.
- CI do Core (GitHub Actions): lint + testes + build → publicar no GitHub Packages (a partir da Fase 6).
- Atualização de instalação é **pull, não push**: escolhe-se um cliente-piloto, roda-se testes + build + smoke local, bump da versão, deploy na Vercel, valida-se no ar, e só então os demais (em lotes). O registro de clientes diz quem está em qual versão.
- **Rollback** = voltar a versão anterior no `package.json` + redeploy (deploys da Vercel são imutáveis e reversíveis).
- **Migrations:** nunca automáticas. Cada arquivo SQL é aplicado manualmente (ou via `supabase db push`) no projeto de cada cliente, na ordem versionada. Mudanças destrutivas só em migrations separadas, depois de backup. Como o Core pode chegar numa versão que espera um schema novo, o par (versão do Core → versão mínima das migrations) fica documentado em `docs/COMPATIBILIDADE.md`.
- Fases 1–5 usam o workspace; nada disso vira obrigação imediata.

## 8. Testes

- **Vitest** na raiz, cobrindo o Core: cálculo de slots (casos de borda: virada de dia, fuso, pausa dentro do expediente, feriado, ausência), revalidação de disponibilidade, schemas Zod.
- Teste de concorrência dedicado (Fase 7): N requests simultâneas ao mesmo slot → exatamente 1 sucesso, demais 409.
- Componentes React: smoke tests (render básico) — sem perseguir 100% de coverage.
- `npx tsc --noEmit` como validação mínima de qualquer mudança (regra do usuário: sem build automático).

## 9. Riscos técnicos e decisões em aberto

| # | Risco/Ponto | Mitigação/Decisão proposta |
|---|---|---|
| 1 | **Fuso horário** — cliente e clientes-finais em fusos diferentes; horários “vazios” na virada do dia | `settings.timezone` por instalação (não do servidor); `date-fns-tz` para converter; slots sempre gerados no fuso do negócio |
| 2 | **Drift de schema** — 100 bancos Supabase evoluindo | Registro de versão de migrations por cliente + `docs/COMPATIBILIDADE.md` (Core↔schema); migração manual supervisionada |
| 3 | **Custo operacional de 100 projetos Supabase** | Plano free até 2 projetos/org → consolidar num plano pago com múltiplos projetos; custo por cliente cabe na mensalidade |
| 4 | **Core inchando com particularidades** | Regra “só entra no Core o que serve ≥2 instalações”; revisão periódica |
| 5 | **Distribuição sem npm público** | GitHub Packages + `.npmrc` com token de leitura por instalação |
| 6 | **Abuso do endpoint público** (spam de agendamentos) | Rate limit + honeypot/turnstile leve no formulário |
| 7 | **LGPD** — dados pessoais de clientes finais | Retenção configurável em `settings`, aviso no formulário, rotina de purga |
| 8 | **Rollback parcial** (Core novo + migration já aplicada) | Migrations sempre aditivas (não destrutivas); Core N lê schema N-1 graceful |

---

## 10. Plano por fases (resumo do prompt.md, seção 9)

| Fase | Entrega | Critério de pronto |
|---|---|---|
| **1. Arquitetura** | Este documento | Aprovado pelo Júlio |
| **2. Fundação** | Monorepo, Core esqueleto, sandbox app rodando, migrations v1, Vitest configurado | `npx tsc --noEmit` limpo; app inicia |
| **3. Agendamento** | Domain + services + repositórios + constraint de conflito + testes de slots | Suíte Vitest do Core verde |
| **4. Painel** | Auth, dashboard, CRUDs, disponibilidade, configurações | Fluxo completo no sandbox |
| **5. Público** | Wizard `/agendar` completo com 409 tratado | Agendamento E2E no sandbox |
| **6. Distribuição** | Segunda instalação + GitHub Packages + runbook | Isolamento validado; atualização controlada testada |
| **7. Produção** | Concorrência, segurança, monitoramento, checklist | Checklist de publicação aprovado |


---

## 3. Modularização e Responsabilidades (Fase 2)

- **`@agendamento/booking-core` (`packages/booking-core/src/index.ts`)**: Exporta exclusivamente domínio (`domain/`), serviços (`services/`), validação (`validation/`) e repositórios (`supabase/`). Não reexporta componentes React.
- **`@agendamento/booking-core/ui` (`packages/booking-core/src/ui/index.ts`)**: Subpath dedicado para componentes visuais reutilizáveis (`SlotGrid`), estilizados com suporte a CSS variables (`--color-primary`).
- **`theme` (`apps/studio-sandbox/src/lib/theme.ts`)**: Centraliza a resolução de tema público (`resolvePublicTheme`) e contraste acessível a partir de `SiteSettings`.
- **`action-handler` (`apps/studio-sandbox/src/lib/action-handler.ts`)**: Padroniza `ActionResult<T>` e `toActionError()` para Server Actions, preservando códigos de erro de domínio (`BookingError`) e autenticação (`UnauthorizedError`).
- **`config` (`apps/studio-sandbox/src/config/site.ts`)**: Mantém fallbacks estáticos da instalação, complementados pelas configurações dinâmicas do banco.

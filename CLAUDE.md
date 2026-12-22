# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## O que é este repositório

Este repositório é o **monorepo da plataforma de agendamento** de Júlio Carneiro:

- **`packages/booking-core`** — pacote npm interno (`@booking/core`) com toda a lógica de agendamento, cálculo de disponibilidade, validações Zod, serviços Supabase e componentes React reutilizáveis. Não contém credenciais nem rotas Next.js.
- **`apps/studio-sandbox`** — instalação de referência (Next.js 14 App Router): landing page + `/agendar` + `/painel`, que importa o Core. Serve de template para novas instalações de clientes.
- **`supabase/migrations`** — migrations SQL versionadas, aplicadas individualmente no Supabase de cada cliente.

**Modelo de negócio:** cada cliente tem sua própria instalação (fork do template), seu próprio projeto Supabase e seu próprio deploy. Nada de multi-tenant centralizado. Ver `docs/ARCHITECTURE.md` para o racional completo.

**Documento-fonte de requisitos:** `prompt.md`. O CLAUDE.md é o resumo operacional; o prompt.md detalha o escopo e as fases.

## Comandos

Trabalhe sempre a partir da raiz do monorepo (npm workspaces):

```bash
npm install                      # instala tudo (raiz + workspaces)
npm run dev -w apps/studio-sandbox   # sobe a instalação de referência
npm run build -w @booking/core       # build do Core (tsc + tsup)
npm test                          # roda todos os testes (Vitest, raiz)
npm test -- booking-core          # testes só do Core
npx vitest run path/to/file.test.ts  # um único arquivo de teste
npx tsc --noEmit                  # checagem de tipos (nunca build completo)
npx supabase migration up         # aplica migrations no Supabase local/vinculado
```

Regra do usuário: **não rodar `npm run build` automaticamente**; validar apenas com `npx tsc --noEmit`. Build completo fica a cargo de deploy/CI.

## Arquitetura (o essencial)

- **Core puro:** `packages/booking-core` não importa nada do app, não lê `process.env` diretamente e não tem credenciais. Toda conexão Supabase chega por injeção de um client já configurado (o app cria o client com `NEXT_PUBLIC_SUPABASE_URL` + chaves próprias e passa ao Core).
- **Fluxo de dependência:** `apps/* → packages/booking-core → supabase-js`. Nunca o contrário.
- **Camadas do Core:** `core/domain` (tipos, regras, slots) → `core/services` (casos de uso) → `core/supabase` (repositórios) → `core/ui` (componentes client, marcados com `"use client"`) → `core/validation` (schemas Zod compartilhados entre client e server).
- **Concorrência:** prevenção de double-booking por constraint SQL (`EXCLUDE USING gist`) + revalidação no servidor antes de inserir. O frontend nunca é fonte de verdade.
- **Migrations:** cada arquivo em `supabase/migrations` é idempotente e versionado; aplicado por projeto Supabase, nunca em banco compartilhado.

## Convenções

- Stack: Next.js 14+ App Router, TypeScript strict, Tailwind, Zod, date-fns, Vitest.
- Componentes de seção em `src/components/sections/`, config white-label em `src/config/site.ts` (placeholders `{{PLACEHOLDER}}` em string literals).
- Rodapé de todo projeto web: "Desenvolvido por Júlio Carneiro" → https://juliocarneirox.vercel.app (ver global CLAUDE.md do usuário para estilo).
- Documentar decisões arquiteturais relevantes em `docs/` (problema → alternativas → escolha → impacto).

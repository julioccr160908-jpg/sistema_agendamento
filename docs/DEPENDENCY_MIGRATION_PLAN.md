# Plano de Migração de Dependências Major (`DEPENDENCY_MIGRATION_PLAN.md`)

**Data:** 22 de dezembro de 2026  
**Referência:** `npm audit` com `9 vulnerabilities (3 moderate, 2 high, 4 critical)` — todas exigindo `isSemVerMajor: true`, sem *patches* compatíveis nas majors atuais (`next@14.2.35`, `zod@3.25.76`, `vitest@2.1.9`).

> **Regra:** Executar cada plano em branch e janela dedicadas, validando `npm ci`, `npm run typecheck`, `npm test` e `npm run build -w @agendamento/studio-sandbox` após cada migração.

---

## Plano A — Next.js 14 (`14.2.35`) → Next.js 16 (`16.5.3`)

- **Vulnerabilidades endereçadas:** `next <=16.3.0-preview.10` (**critical**) e `postcss@8.4.31` nested em `next` (**high**).
- **Compatibilidade com React:** Next.js 15/16 exige avaliação de atualização de `react@18.3.1` / `react-dom@18.3.1` → `react@19` (e `@types/react`, `@types/react-dom`).
- **Mudanças em APIs e rotas afetadas:**
  - `cookies()` e `headers()` passaram a ser assíncronos (`await cookies()`, `await headers()`). Arquivos afetados:
    - `apps/studio-sandbox/src/lib/supabase/auth.ts`
    - `apps/studio-sandbox/src/app/agendar/actions.ts`
  - Revisar `apps/studio-sandbox/src/middleware.ts` (compatibilidade com Runtime Edge / proxy conventions).
  - Revisar `apps/studio-sandbox/next.config.mjs` (`transpilePackages`, `images.unoptimized: true`, `headers()`).
  - Revisar `apps/studio-sandbox/src/app/api/auth/logout/route.ts` e `apps/studio-sandbox/src/app/api/painel/dashboard/route.ts`.
- **Server Actions:** Validar serialização de `ActionResult<T>`, cookies de sessão e fluxo de `login`/`logout`.
- **Riscos e testes:**
  - Regressão em hidratação/SSR com React 19 (`ThemeProvider.tsx`, `layout.tsx`).
  - Re-executar testes de autorização, build completo e smoke test manual em `/`, `/agendar`, `/login` e `/painel`.
- **Esforço estimado:** Médio/Alto (1–2 dias em branch dedicada).

---

## Plano B — Zod 3 (`3.25.76`) → Zod 4 (`4.6.7`)

- **Vulnerabilidades endereçadas:** `zod <4.6.6` (**high**, GHSA-mrhx-c7xc-m3w5).
- **Schemas e arquivos afetados:**
  - `packages/booking-core/src/validation/index.ts` (schemas compartilhados)
  - `packages/booking-core/src/validation/validation.test.ts`
  - `apps/studio-sandbox/src/app/painel/actions.ts` (`lgpdEmailSchema`, `validateInput`)
  - `apps/studio-sandbox/src/app/agendar/actions.ts` (`availabilityQuerySchema`, `createBookingInputSchema`)
- **APIs incompatíveis e inferência de tipos:**
  - Verificar alterações em `error.issues`, mensagens de erro customizadas, `z.string().email()` / `z.string().trim()` e `z.infer<typeof schema>`.
  - Garantir que `packages/booking-core` e `apps/studio-sandbox` usem a mesma versão major (`^4.x`) para evitar duplicidade no `node_modules`.
- **Testes de regressão:**
  - Validar `validation.test.ts`, criação de agendamento, formulários do painel e ações LGPD.
- **Esforço estimado:** Baixo (0,5 dia).

---

## Plano C — Vitest 2 (`2.1.9`) → Vitest 5 (`5.1.2`)

- **Vulnerabilidades endereçadas:** `vitest` (**critical**), `tinypool` (**critical**), `vite` (**critical**), `@vitest/mocker` (**moderate**), `vite-node` (**moderate**), `esbuild` (**moderate**) — **todas `devDependencies`**.
- **Compatibilidade com Vite e plugins:**
  - Atualizar apenas `vitest` na raiz (`package.json`), deixando o npm resolver as versões compatíveis de `vite`, `tinypool`, `vite-node`, `@vitest/mocker` e `esbuild`.
- **Configurações afetadas:**
  - `vitest.config.ts`
  - `packages/booking-core/package.json`
- **Testes afetados:**
  - Todos os 9 arquivos unitários (`slots.test.ts`, `get-day-slots.test.ts`, `business-day-bounds.test.ts`, `rate-limit.test.ts`, `validation.test.ts`, `audit-lgpd.test.ts`, `overlaps.test.ts`, `theme.test.ts`, `security.test.ts`).
  - Verificar `vi.mock` e imports dinâmicos em `security.test.ts`.
- **Esforço estimado:** Baixo (0,5 dia).

---

## Ordem Recomendada de Execução

1. **Plano C (Vitest 2 → 5)** — baixo risco, apenas `devDependencies`.
2. **Plano B (Zod 3 → 4)** — baixo risco, escopo pequeno e bem testado.
3. **Plano A (Next.js 14 → 16)** — maior impacto, executar por último com smoke test completo.

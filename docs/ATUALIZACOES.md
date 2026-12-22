# Runbook — Atualização do Core e migrations

> Como evoluir o sistema sem quebrar as instalações dos clientes.
> Princípio: **pull em lotes, nunca push automático.**

## Versionamento

- `@agendamento/booking-core` segue **semver**:
  - **patch** (1.2.3 → 1.2.4): correção de bug, sem mudança de schema.
  - **minor** (1.2.0): nova funcionalidade compatível com migrations existentes.
  - **major** (2.0.0): quebra de contrato; exige migration + janela de atualização planejada.
- Toda versão do Core declara em `docs/COMPATIBILIDADE.md` a versão mínima de schema exigida.

## Publicar uma nova versão

1. Abra PR com a mudança no Core + testes.
2. CI obrigatório antes do merge: `npx tsc --noEmit` + `vitest run` verde.
3. Mude a versão no `packages/booking-core/package.json`.
4. Na Fase 6+: GitHub Actions publica no GitHub Packages. Antes disso, o workspace já distribui para novas instalações.

## Atualizar uma instalação

Ordem por lote: **1 piloto → 2–3 clientes → demais**.

1. Atualize a instalação do piloto:
   ```bash
   npm install @agendamento/booking-core@<nova-versão>
   npx tsc --noEmit
   npm test
   ```
2. Rode as migrations necessárias **antes ou junto** (ver compatibilidade):
   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```
3. Deploy na Vercel e smoke test no ar (`/agendar` cria agendamento; painel opera).
4. Marque o cliente como atualizado no registro (`docs/CLIENTES.md`).
5. Repita nos lotes seguintes, um por vez.

## Rollback

- **Código:** volte a versão no `package.json` + redeploy (deploys Vercel são imutáveis — rollback instantâneo).
- **Migration:** migrations são **sempre aditivas**; rollback = versão anterior do código, que continua lendo o schema novo (colunas/tabelas extras são ignoradas). Nunca "desfazer" uma migration destrutiva — em vez disso, nova migration forward-only.

## Regras

- Nunca atualize mais de um lote sem validar o anterior no ar.
- Nunca publique versão do Core que exija migration não aplicada (checar `COMPATIBILIDADE.md`).
- Mudanças destrutivas no banco exigem: backup do projeto Supabase + migration separada + aviso prévio ao cliente.
- Agenda de manutenção: atualizações fora do horário de funcionamento do cliente.

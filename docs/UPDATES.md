# Atualizações e Distribuição do `@agendamento/booking-core` (`UPDATES.md`)

## Estratégia de Distribuição

- **Estado atual:** `@agendamento/booking-core` está com `"private": true` no `package.json` e é consumido via monorepo (`workspaces`).
- **Evolução para dezenas/centenas de clientes:** Publicar no **GitHub Packages** com versionamento semântico (`SemVer`), removendo `"private": true` e configurando `publishConfig.registry` apenas quando houver CI de release.

## Fluxo Seguro de Atualização por Cliente

1. Executar `npm run typecheck` e `npm test` antes de qualquer release.
2. Verificar migrations pendentes (`supabase migration list`) e realizar backup/snapshot no Supabase antes de aplicar DDL.
3. Aplicar novas migrations manualmente com autorização explícita (nunca *auto-migrate* cego em produção).
4. Atualizar versão do pacote/app e validar `/api/health`.

# Compatibilidade Core ↔ Schema

> Toda versão do `@agendamento/booking-core` declara aqui a versão mínima de
> migrations exigida. Ao atualizar um cliente, aplique as migrations ANTES (ou junto com) o bump do Core.

| Core versão | Migrations mínimas | Notas |
|---|---|---|
| 0.1.x | 0002 | Schema inicial + prevenção de conflitos envolvendo "qualquer profissional" |

## Como ler esta tabela
- "Migrations mínimas" = último arquivo de `supabase/migrations/` que precisa estar aplicado no Supabase do cliente.
- Se o Core novo exige `0003` e o cliente está no `0002`, rode `0003` primeiro — migrations são forward-only.

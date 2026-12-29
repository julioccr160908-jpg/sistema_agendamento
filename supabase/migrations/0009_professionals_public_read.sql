-- 0009 — Protege dados pessoais (email, phone) em public.professionals.
-- Revoga SELECT amplo de tabela de PUBLIC, anon e authenticated e concede SELECT
-- em nível de coluna apenas para os campos públicos (id, name, slug, bio, active, sort_order).
-- O acesso administrativo completo (incluindo email e phone) é realizado exclusivamente
-- pelo servidor via `service_role` (getAdminClient()), preservando o painel administrativo
-- e o agendamento público sem expor PII via PostgREST para anon ou authenticated sem admin.

revoke select on table public.professionals from public, anon, authenticated;
grant select (id, name, slug, bio, active, sort_order) on table public.professionals to anon, authenticated;

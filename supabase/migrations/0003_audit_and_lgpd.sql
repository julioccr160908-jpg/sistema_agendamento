-- 0003 — Auditoria administrativa (append-only) e suporte técnico à LGPD.
-- Compatível com 0001_initial_schema.sql e 0002_booking_overlap_any_professional.sql.

-- 1. Índices para consulta de auditoria
create index if not exists idx_audit_log_created_at
  on public.audit_log (created_at desc);

create index if not exists idx_audit_log_entity
  on public.audit_log (entity, entity_id);

-- 2. Proteção contra alteração ou exclusão de registros de auditoria (append-only)
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log is append-only: updates and deletes are not permitted'
    using errcode = '42501';
end;
$$;

drop trigger if exists audit_log_immutable on public.audit_log;
create trigger audit_log_immutable
before update or delete on public.audit_log
for each row execute function public.prevent_audit_log_mutation();

-- 3. Suporte à anonimização de titulares em bookings (preservando histórico da agenda)
alter table public.bookings
  add column if not exists anonymized_at timestamptz;

create index if not exists idx_bookings_customer_email_lower
  on public.bookings (lower(customer_email))
  where anonymized_at is null;

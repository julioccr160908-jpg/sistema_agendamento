-- 0010 — Atualiza automaticamente bookings.updated_at em qualquer UPDATE.
-- Mantém o comportamento atual de INSERT (default now()), não altera registros
-- históricos e não interfere em audit_log, RLS ou transições de status.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end;
$$;

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at
before update on public.bookings
for each row execute function public.set_updated_at();
